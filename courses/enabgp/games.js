/* Uptime — cours ENARSI « BGP : sessions, iBGP et IPv6 » : mini-jeux propres au cours.
   Chaque verdict vient du modèle du simulateur (G.ABGP : sessions, next-hop, réflexion, AS_PATH), jamais d'une réponse figée,
   et les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.ABGP, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const show = (L, r, cmd) => { const S = E.session(L, r); S.mode = 'priv'; return E.exec(S, cmd).out || ''; };
const seg = (k, opts, on) => `<div class="ab-seg" role="group" aria-labelledby="ab-l-${k}">${opts.map((x, i) => `<button type="button" class="btn ghost sm" data-f="${k}" data-i="${i}" aria-pressed="${x[0] === on}">${esc(x[1])}</button>`).join('')}</div>`;
const tasksHtml = l => `<ol class="ab-tasks">${l.map((t, i) => `<li data-t="${i}"><span class="ab-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
// Mémorise les consignes remplies ; appelle solve() une seule fois, quand toutes le sont
const tracker = (el, n, solve, win) => { const done = Array(n).fill(false); let won = false; return l => { l.forEach((v, i) => { if (v && !done[i]) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, win); solve(); } return won; }; };

// ------------------------------------------------------------ abterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? } ; ran(regex, routeur?) : commande déjà tapée ?
W.abterm = (el, o = {}, solve = () => {}) => {
  const lab = LABS.find(l => l.id === o.lab), L = E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], T = {}; let cur = tabs[0];
  if (o.solved) for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]);
  for (const [r, t] of o.prep || []) play(L, r, t);
  for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; }
  el.innerHTML = `<div class="game ab ab-term">${tasksHtml(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="ab-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="ab-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, o.tasks.length, solve, `<b>C'est fait.</b> ${o.win || ''}`), ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show ip b\w*/, 'show ip bgp').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); mark(o.tasks.map(t => { try { return !!t.c(L, E.api, ran); } catch (e) { return false; } })); };
  const mount = $(el, '.ab-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="ab-out"></pre><input class="ab-in" aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const tab = r => { cur = r; for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab(b.dataset.tab); T[cur].focus(); } });
  tab(cur); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._ab = { L, exec: (r, t) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of t.split('\n')) { E.exec(S, l); on(r)(l); } } };
};

// ------------------------------------------------------------ abspot : trouver dans une sortie la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.abspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('ab');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="ab-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="ab-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l, y = A.includes(i); b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(y, r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ abopen : une session entre loopbacks, réglage par réglage
const OPEN = [
  { k: 'us', t: 'neighbor 9.9.9.1 update-source', o: [['', '(absent)'], ['gi0/0/0', 'GigabitEthernet0/0/0'], ['lo0', 'Loopback0']] },
  { k: 'mh', t: 'neighbor 9.9.9.1 ebgp-multihop', o: [['', '(absent)'], ['1', '1'], ['2', '2']] },
  { k: 'rid', t: 'bgp router-id', o: [['9.9.9.1', '9.9.9.1'], ['10.255.0.1', '10.255.0.1']] },
  { k: 'tm', t: 'neighbor 9.9.9.1 timers', o: [['10 30', '10 30'], ['20 60', '20 60'], ['', '(absent)']] },
  { k: 'act', t: 'address-family ipv4', o: [['0', 'pas d\'activate'], ['1', 'neighbor … activate']] },
];
W.abopen = (el, o = {}, solve = () => {}) => {
  const st = { us: '', mh: '', rid: '9.9.9.1', tm: '10 30', act: '0' }; let won = false;
  el.innerHTML = `<div class="game ab ab-open"><div class="ab-cfgs"><div class="ab-card"><h5>R1 · AS 65001 (à toi)</h5><div class="ab-form"></div></div>
    <div class="ab-card"><h5>ISP1 · AS 64500 (bien configuré)</h5><pre class="cfgx">interface Loopback0
 ip address 9.9.9.1 255.255.255.255
router bgp 64500
 bgp router-id 9.9.9.1
 timers bgp 60 180 60
 neighbor 10.255.0.1 remote-as 65001
 neighbor 10.255.0.1 ebgp-multihop 2
 neighbor 10.255.0.1 update-source Loopback0</pre><h5>Ce que R1 affiche</h5><pre class="cfgx ab-see" aria-live="polite"></pre></div></div><div class="gfb" aria-live="polite"></div></div>`;
  $(el, '.ab-form').innerHTML = OPEN.map(f => `<div class="ab-f"><span class="ab-l" id="ab-l-${f.k}">${f.t}</span>${seg(f.k, f.o, st[f.k])}</div>`).join('');
  const draw = () => {
    const L = E.createLab({ routers: {
      R1: { ifs: { 'Gi0/0/0': { ip: '192.0.2.2/30' }, Lo0: { ip: '10.255.0.1/32' } }, cfg: `ip route 9.9.9.1 255.255.255.255 192.0.2.1\nrouter bgp 65001\n bgp router-id ${st.rid}\n no bgp default ipv4-unicast\n neighbor 9.9.9.1 remote-as 64500\n${st.us ? ` neighbor 9.9.9.1 update-source ${st.us}\n` : ''}${st.mh ? ` neighbor 9.9.9.1 ebgp-multihop ${st.mh}\n` : ''}${st.tm ? ` neighbor 9.9.9.1 timers ${st.tm}\n` : ''}${st.act === '1' ? ' address-family ipv4\n neighbor 9.9.9.1 activate' : ''}` },
      ISP1: { ifs: { 'Gi0/0/0': { ip: '192.0.2.1/30' }, Lo0: { ip: '9.9.9.1/32' } }, cfg: 'ip route 10.255.0.1 255.255.255.255 192.0.2.2\nrouter bgp 64500\n bgp router-id 9.9.9.1\n timers bgp 60 180 60\n neighbor 10.255.0.1 remote-as 65001\n neighbor 10.255.0.1 ebgp-multihop 2\n neighbor 10.255.0.1 update-source lo0' } }, links: [['R1:Gi0/0/0', 'ISP1:Gi0/0/0']] });
    const s = L.c.sess['R1||9.9.9.1'], up = s.st === 'Established', sum = show(L, 'R1', 'show ip bgp summary | include ^9'), lg = L.R.R1.log.slice(-1)[0], end = show(L, 'R1', 'show ip bgp neighbors 9.9.9.1 | include External BGP|hold time is');
    el.querySelectorAll('[data-f]').forEach(b => { const f = OPEN.find(x => x.k === b.dataset.f), y = f.o[+b.dataset.i][0] === st[f.k]; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $(el, '.ab-see').textContent = `R1# show ip bgp summary\n${sum ? 'Neighbor  AS     State/PfxRcd\n' + sum.trim().split(/\s+/).filter((x, i, l) => i === 0 || i === 2 || i === l.length - 1).join('  ') : '(9.9.9.1 n\'apparaît pas)'}\nR1# show ip bgp neighbors 9.9.9.1\n${end.split('\n').map(x => x.trim()).join('\n')}\nR1# show logging\n${s.log || (up ? '%BGP-5-ADJCHANGE: neighbor 9.9.9.1 Up' : lg && !/ADJ/.test(lg) ? lg.replace(/^.*?: /, '') : '(rien sur BGP)')}`;
    if (up) { fb(el, true, `<b>Established</b>, avec un hold time négocié de ${s.hold} s. Tu as franchi les étages dans l'ordre : la famille d'adresses, la distance, l'adresse source, puis le contenu de l'OPEN (router-id, minuteries).`); if (!won) { won = true; solve(); } }
    else fb(el, true, s.naf ? 'Le voisin n\'apparaît pas dans le résumé IPv4 : aucune famille ne le concerne.' : s.ndc ? 'Idle, et R1 le dit lui-même : ce voisin eBGP n\'est pas directement connecté. Il n\'essaie même pas.' : s.st === 'Active' ? `R1 appelle depuis ${s.src} et se fait refuser : ISP1 attend une autre adresse.` : /2\/3/.test(s.code) ? 'TCP passe, l\'OPEN est refusé : deux routeurs portent le même identifiant.' : /2\/6/.test(s.code) ? 'L\'OPEN est refusé pour sa minuterie. 001E en hexadécimal, c\'est 30. Relis la configuration d\'ISP1.' : s.why);
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = OPEN.find(x => x.k === b.dataset.f); st[f.k] = f.o[+b.dataset.i][0]; draw(); });
  draw();
};

// ------------------------------------------------------------ abnh : quel next-hop le routeur de droite lit-il ?
// opts.rounds = [{ p, lab: { routers, links }, at, vrf?, pfx, o: [adresses], w }] ; la bonne réponse est celle que calcule le modèle
W.abnh = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = E.createLab(r.lab), path = E.api.paths(L, r.at, r.pfx, r.vrf)[0], a = r.o.indexOf(path ? path.nh : ''), ok = path && path.valid; b.classList.add('ab');
  b.innerHTML = `<p class="pickq">${r.p}</p><pre class="cfgx ab-net">${esc(r.net)}</pre><p class="ab-q" aria-live="polite">Dans la table BGP de ${r.at}, quel est le next-hop de ${esc(r.pfx)} ?</p><div class="ab-chips">${r.o.map((x, i) => `<button type="button" class="chip" data-n="${i}">${esc(x)}</button>`).join('')}</div><div class="ab-chips ab-use" hidden><button type="button" class="chip" data-u="1">${r.at} peut l'utiliser</button><button type="button" class="chip" data-u="0">${r.at} ne sait pas le joindre</button></div>`; let good = true;
  b.addEventListener('click', e => {
    const n = e.target.closest('[data-n]'), u = e.target.closest('[data-u]');
    if (n && !b.dataset.s) { b.dataset.s = 1; good = +n.dataset.n === a; b.querySelectorAll('[data-n]').forEach(x => { x.disabled = true; if (+x.dataset.n === a) x.classList.add('right'); else if (x === n) x.classList.add('ab-bad'); }); $(b, '.ab-use').hidden = false; $(b, '.ab-q').textContent = 'Et ce next-hop est-il utilisable ?'; return; }
    if (u && b.dataset.s === '1') { b.dataset.s = 2; const y = (u.dataset.u === '1') === !!ok; b.querySelectorAll('[data-u]').forEach(x => { x.disabled = true; if ((x.dataset.u === '1') === !!ok) x.classList.add('right'); else if (x === u) x.classList.add('ab-bad'); }); done(good && y, r.w); }
  });
}, solve, o.intro || 'Deux questions par manche : le next-hop reçu, puis son utilité.');

// ------------------------------------------------------------ abrr : qui reçoit quoi, selon qui est client du reflector
W.abrr = (el, o = {}, solve = () => {}) => {
  const N = ['A', 'B', 'C'], cl = { A: false, B: false, C: false }, seenN = new Set();
  const G3 = ['Sans aucun client : constate qu\'aucun LAN ne traverse RR.', 'Avec <b>un seul</b> client : trouve la paire qui reste séparée.', 'Fais circuler les trois LAN avec le <b>minimum</b> de clients.'];
  el.innerHTML = `<div class="game ab ab-rr">${tasksHtml(G3)}<div class="ab-rrg"><div class="ab-rrs"></div><div><h5>router bgp 65001, sur RR</h5><div class="ab-rrc">${N.map(n => `<button type="button" class="btn ghost sm" data-c="${n}" aria-pressed="false">${n} route-reflector-client</button>`).join('')}</div><h5>Qui a appris le LAN de qui ?</h5><div class="ab-scroll"><table class="ab-tbl"><thead><tr><th></th>${N.map(n => `<th scope="col">LAN de ${n}</th>`).join('')}</tr></thead><tbody></tbody></table></div><button type="button" class="btn sm ab-ok">Je valide cette situation</button></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, 3, solve, 'La règle tient en une phrase : RR relaie une route iBGP dès que <b>l\'émetteur ou le destinataire</b> est client. Deux clients et un non-client suffisent donc ici. Deux non-clients, eux, ont toujours besoin d\'une session directe.');
  const model = () => { const nb = N.map((n, i) => ` neighbor 10.0.${i}.2 remote-as 65001${cl[n] ? `\n neighbor 10.0.${i}.2 route-reflector-client` : ''}`).join('\n'); return E.createLab({ routers: { RR: { ifs: Object.fromEntries(N.map((n, i) => [`Gi0/0/${i}`, { ip: `10.0.${i}.1/30` }])), cfg: `router bgp 65001\n bgp router-id 1.1.1.1\n${nb}` }, ...Object.fromEntries(N.map((n, i) => [n, { ifs: { 'Gi0/0/0': { ip: `10.0.${i}.2/30` }, Lo1: { ip: `172.16.${i}.1/24` } }, cfg: `router bgp 65001\n bgp router-id 2.2.2.${i + 1}\n neighbor 10.0.${i}.1 remote-as 65001\n network 172.16.${i}.0 mask 255.255.255.0` }])) }, links: N.map((n, i) => [`RR:Gi0/0/${i}`, `${n}:Gi0/0/0`]) }); };
  const has = (L, a, b) => a === b || E.api.paths(L, a, `172.16.${N.indexOf(b)}.0/24`).length > 0; let L = null;
  const draw = () => {
    L = model(); const P = { A: [60, 50], B: [240, 50], C: [150, 200] }; $(el, 'tbody').innerHTML = N.map(a => `<tr><th scope="row">${a}</th>${N.map(b => `<td class="${a === b ? '' : has(L, a, b) ? 'y' : 'n'}">${a === b ? 'le sien' : has(L, a, b) ? 'reçu' : 'absent'}</td>`).join('')}</tr>`).join('');
    el.querySelectorAll('[data-c]').forEach(b => { b.classList.toggle('on', cl[b.dataset.c]); b.setAttribute('aria-pressed', cl[b.dataset.c]); });
    $(el, '.ab-rrs').innerHTML = `<svg viewBox="0 0 300 240" role="img" aria-label="RR au centre, reliant A, B et C">${N.map(n => `<line x1="150" y1="110" x2="${P[n][0]}" y2="${P[n][1]}" class="${cl[n] ? 'cl' : ''}"/>`).join('')}<circle cx="150" cy="110" r="30" class="rr"/><text x="150" y="115">RR</text>${N.map(n => `<circle cx="${P[n][0]}" cy="${P[n][1]}" r="24" class="${cl[n] ? 'cl' : ''}"/><text x="${P[n][0]}" y="${P[n][1] + 5}">${n}</text>`).join('')}</svg>`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (b) { cl[b.dataset.c] = !cl[b.dataset.c]; draw(); fb(el, true, 'Lis le tableau, puis valide.'); return; } if (!e.target.closest('.ab-ok')) return;
    const n = N.filter(x => cl[x]).length, all = N.every(a => N.every(b2 => has(L, a, b2))), g = [n === 0 && !N.some(a => N.some(b2 => a !== b2 && has(L, a, b2))), n === 1 && !all, n === 2 && all]; seenN.add(n);
    fb(el, g.some(Boolean), n === 0 ? 'Aucun client : la règle iBGP s\'applique. Ce qui vient d\'un voisin interne ne repart pas vers un autre.' : n === 1 ? `${N.find(x => cl[x])} échange avec tout le monde. ${N.filter(x => !cl[x]).join(' et ')}, non clients tous les deux, restent séparés.` : n === 2 ? 'Deux clients : les trois LAN circulent.' : 'Trois clients : tout circule, mais tu as fait plus que nécessaire.'); mark(g);
  });
  draw(); fb(el, true, 'Commence sans rien toucher, et valide.');
};

// ------------------------------------------------------------ abas : l'AS_PATH vu de chaque côté (AS sur 32 bits, AS privé, local-as)
const ASF = [
  { k: 'rpa', t: 'neighbor OLD remove-private-as', o: [['', '(absent)'], ['remove-private-as', 'configuré']] },
  { k: 'las', t: 'neighbor OLD local-as', o: [['', '(absent)'], ['local-as 64497', '64497'], ['local-as 64497 no-prepend replace-as', '64497 no-prepend replace-as']] },
];
W.abas = (el, o = {}, solve = () => {}) => {
  const st = { rpa: '', las: '' }, GO = ['OLD voit la doublure des AS sur 32 bits, et l\'AS privé du club : <code>23456 65010</code>.', 'Cache l\'AS privé : OLD ne voit plus que <code>23456</code>.', 'Aurora change d\'identité pour OLD : NEW doit lire exactement <code>64520 64497</code>.'];
  el.innerHTML = `<div class="game ab ab-as">${tasksHtml(GO)}<div class="ab-chain"><div><b>CLUB</b><span>AS 65010<br>(privé)</span></div><i aria-hidden="true"></i><div class="me"><b>AURORA</b><span>AS 65550<br>(32 bits)</span></div><i aria-hidden="true"></i><div><b>OLD</b><span>AS 64520<br>(16 bits seulement)</span></div><i aria-hidden="true"></i><div><b>NEW</b><span>AS 64530<br>(32 bits)</span></div></div><div class="ab-card"><h5>Sur AURORA, vers OLD</h5><div class="ab-form"></div></div><div class="ab-scroll"><table class="ab-tbl"><thead><tr><th scope="col">Routeur</th><th scope="col">AS_PATH affiché pour 172.16.10.0/24, le LAN du club</th></tr></thead><tbody></tbody></table></div><div class="gfb" aria-live="polite"></div></div>`;
  $(el, '.ab-form').innerHTML = ASF.map(f => `<div class="ab-f"><span class="ab-l" id="ab-l-${f.k}">${f.t}</span>${seg(f.k, f.o, st[f.k])}</div>`).join('');
  const mark = tracker(el, 3, solve, '<code>23456</code> n\'est l\'AS de personne : c\'est ce qu\'un routeur 16 bits affiche à la place d\'un AS trop grand. Le vrai numéro voyage à côté, dans l\'attribut AS4_PATH, et NEW le reconstitue. Quant à <code>local-as</code>, il ajoute une identité ; seul <code>replace-as</code> efface l\'autre.');
  const draw = () => {
    const L = E.createLab({ routers: {
      CLUB: { ifs: { 'Gi0/0/0': { ip: '10.0.0.2/30' }, Lo1: { ip: '172.16.10.1/24' } }, cfg: 'router bgp 65010\n neighbor 10.0.0.1 remote-as 65550\n network 172.16.10.0 mask 255.255.255.0' },
      AUR: { ifs: { 'Gi0/0/0': { ip: '10.0.0.1/30' }, 'Gi0/0/1': { ip: '10.0.1.1/30' } }, cfg: `router bgp 65550\n neighbor 10.0.0.2 remote-as 65010\n neighbor 10.0.1.2 remote-as 64520${st.las ? '\n neighbor 10.0.1.2 ' + st.las : ''}${st.rpa ? '\n neighbor 10.0.1.2 ' + st.rpa : ''}` },
      OLD: { old: true, ifs: { 'Gi0/0/0': { ip: '10.0.1.2/30' }, 'Gi0/0/1': { ip: '10.0.2.1/30' } }, cfg: `router bgp 64520\n neighbor 10.0.1.1 remote-as ${st.las ? 64497 : 23456}\n neighbor 10.0.2.2 remote-as 64530` },
      NEW: { ifs: { 'Gi0/0/0': { ip: '10.0.2.2/30' } }, cfg: 'router bgp 64530\n neighbor 10.0.2.1 remote-as 64520' } }, links: [['CLUB:Gi0/0/0', 'AUR:Gi0/0/0'], ['AUR:Gi0/0/1', 'OLD:Gi0/0/0'], ['OLD:Gi0/0/1', 'NEW:Gi0/0/0']] });
    const v = r => { const p = E.api.best(L, r, '172.16.10.0/24'); return p ? NS.pathTxt(L.R[r], p) : '(rien reçu)'; }, old = v('OLD'), nw = v('NEW');
    el.querySelectorAll('[data-f]').forEach(b => { const f = ASF.find(x => x.k === b.dataset.f), y = f.o[+b.dataset.i][0] === st[f.k]; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $(el, 'tbody').innerHTML = [['AURORA', v('AUR')], ['OLD', old], ['NEW', nw]].map(([a, b]) => `<tr><th scope="row">${a}</th><td><code>${esc(b)}</code></td></tr>`).join('');
    if (!mark([old === '23456 65010', old === '23456', nw === '64520 64497'])) fb(el, true, `OLD lit <code>${esc(old)}</code>, NEW lit <code>${esc(nw)}</code>.`);
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = ASF.find(x => x.k === b.dataset.f); st[f.k] = f.o[+b.dataset.i][0]; draw(); });
  draw();
};

// ------------------------------------------------------------ absee : ouvrir une session au bon étage (tri d'indices par étage de la méthode)
// opts.rounds = [{ sym, out, o: [étages], a, w }] : une sortie, et l'étage où chercher
const FLOORS = ['Chemin vers le voisin', 'TCP 179', 'OPEN', 'Famille d\'adresses', 'Réception (filtre, boucle)', 'Next-hop et élection'];
W.absee = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  b.classList.add('ab'); b.innerHTML = `<p class="pickq">${r.sym}</p><pre class="cfgx ab-net">${esc(r.out)}</pre><p class="ab-q">À quel étage la panne se trouve-t-elle ?</p><div class="ab-floors">${FLOORS.map((f, i) => `<button type="button" data-n="${i}"><b>${i + 1}</b>${f}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-n]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const y = +t.dataset.n === r.a; b.querySelectorAll('[data-n]').forEach(x => { x.disabled = true; if (+x.dataset.n === r.a) x.classList.add('right'); else if (x === t) x.classList.add('ab-bad'); }); done(y, r.w); });
}, solve, o.intro || 'Six étages, toujours dans le même ordre. Clique celui que la sortie accuse.');
})(typeof window !== 'undefined' ? window : globalThis);

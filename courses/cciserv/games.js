/* Uptime — cours CCIE « Services dual-stack » : mini-jeux propres au cours.
   Les verdicts sont recalculés par le modèle du simulateur (G.CSRV) : élections, coupures, annonces, traductions. Les réponses se
   comparent par index ou identifiant, jamais par libellé affiché (la typographie de l'application change les espaces). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.CSRV, E = X.E, LABS = X.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); return S; };
const conf = (L, r, text) => play(L, r, 'configure terminal\n' + text + '\nend');
const solved = lab => { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); return L; };
const clean = L => { L.ev = []; for (const r of Object.values(L.R)) r.out.length = 0; for (const d of X.devs(L)) d.dbg = {}; return L; };
const goals = T => `<ol class="sv-tasks">${T.map((t, i) => `<li data-t="${i}"><span class="sv-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
const seg = (id, lab, opts) => `<div class="sv-f"><span class="sv-l" id="sv-${id}">${lab}</span><div class="sv-seg" role="group" aria-labelledby="sv-${id}">${opts.map(([v, t]) => `<button type="button" class="btn ghost sm" data-f="${id}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`;
const press = (el, st) => el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
const tickOff = (el, got) => got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));
const dl = R => `<dl class="sv-dl">${R.map(([a, b, c]) => `<dt>${a}</dt><dd class="${c || ''}">${b}</dd>`).join('')}</dl>`;

// ------------------------------------------------------------ svterm : de vrais équipements dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[équipement, commandes]], tabs: [équipements], tasks: [{ t, c(L, api, ran), sol: [équipement, commandes] }], win? } ; sol sert aux tests
W.svterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false); for (const [r, t] of o.prep || []) conf(L, r, t); clean(L);
  let won = false; const T = {}; el.innerHTML = `<div class="game sv sv-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="sv-tabs" role="group" aria-label="Équipement">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="sv-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  // les commandes réellement comprises sont relues dans le journal du simulateur, mots complets
  const ran = (re, r) => L.ev.some(e => e.k === 'cmd' && (!r || e.d === r) && re.test(e.cmd)) || log.some(x => (!r || x.r === r) && re.test(x.l));
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api, ran); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const on = r => l => { if (!X.isKit(L.D[r])) log.push({ r, l: String(typeof l === 'string' ? l : '').trim().replace(/\s+/g, ' ') }); for (const k of tabs) if (T[k] && T[k].flush) T[k].flush(); check(); };
  const mount = $(el, '.sv-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: X.isKit(L.D[r]) ? `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.` : `${r} : poste Debian simulé. « help » liste les outils.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="sv-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  // le temps passe aussi dans la leçon : les clients sans bail reviennent demander, et les debugs parlent
  const tm = setInterval(() => { if (!el.isConnected) return clearInterval(tm); if (E.tick(L, 1000)) { for (const k of tabs) if (T[k].flush) T[k].flush(); check(); } }, 1000);
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ svspot : trouver dans une sortie réelle la ligne qui répond à la question
// opts.rounds = [{ p, get: { lab, solved?, prep?, dev, cmd, cut? }, re, w }] : la sortie vient du simulateur, la réponse est la ligne qui satisfait re
const output = g => { const lab = labOf(g.lab), L = g.solved ? solved(lab) : E.createLab(lab); for (const [r, t] of g.prep || []) conf(L, r, t); if (g.cut) conf(L, g.cut.split(':')[0], `interface ${g.cut.split(':')[1]}\nshutdown`); const S = E.session(L, g.dev); if (S.kind === 'ios') S.mode = 'priv'; return E.exec(S, g.cmd).out || ''; };
W.svspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const T = output(r.get).split('\n'), A = T.map((l, i) => r.re.test(l) ? i : -1).filter(i => i >= 0); b.classList.add('sv');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="sv-lines" role="group" aria-label="Sortie de ${r.get.dev}"><span class="sv-nl">${esc(r.get.dev + (/^rt|^sw/.test(r.get.dev) ? '# ' : ':~$ ') + r.get.cmd)}</span>${T.map((l, i) => l.trim() ? `<button type="button" data-l="${i}" ${A.includes(i) ? 'data-y="1"' : ''}>${esc(l)}</button>` : '<span class="sv-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(A.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ le cadre des bancs : consignes, réglages, résultat recalculé par le simulateur
// run(st) rend { rows, fb: [ok, html], got: [index des consignes remplies], extra? }
function bench(el, solve, { tasks, ctl, st, run, log }) {
  let won = false; const got = tasks.map(() => false);
  el.innerHTML = `<div class="game sv">${goals(tasks)}<div class="sv-bench"><div class="sv-card">${ctl.map(c => seg(...c)).join('')}</div><div>${log ? '<div class="sv-log sv-if"></div>' : ''}<div class="sv-res"></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = first => { press(el, st); const r = run(st); if (log) $(el, '.sv-if').innerHTML = r.extra || ''; $(el, '.sv-res').innerHTML = dl(r.rows); if (!first) r.got.forEach(i => { got[i] = true; }); tickOff(el, got); fb(el, r.fb[0], r.fb[1]); if (!won && got.every(Boolean)) { won = true; solve(); } };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw(true); // l'état de départ ne coche rien : il faut agir
}
const sec = ms => ms === Infinity ? 'jamais rétabli' : ms === 0 ? 'aucune' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(ms % 1000 ? 1 : 0).replace('.', ',') + ' s';

// ------------------------------------------------------------ svprio : priorité, décrément, préemption. Qui porte la passerelle ?
W.svprio = (el, o = {}, solve = () => {}) => bench(el, solve, {
  tasks: ['Le suivi agit, la priorité baisse, et pourtant <b>rien</b> ne bascule. Trouve un tel réglage.', 'Fais basculer l\'IPv4 <b>seule</b> : la panne la plus sournoise.', 'Les <b>deux</b> familles basculent, et l\'API répond partout.'],
  ctl: [['p', 'Priorité de rt-siege01 (rt-siege02 : 100)', [[110, '110'], [120, '120'], [150, '150']]], ['d', 'Suivi du lien opérateur · decrement', [[10, '10'], [30, '30'], [60, '60']]], ['e', 'rt-siege02 · preempt', [['1', 'oui'], ['0', 'non']]], ['s', 'Le groupe IPv6 suit l\'objet 1', [['1', 'oui'], ['0', 'non']]]],
  st: { p: 150, d: 10, e: '1', s: '1' },
  run: st => {
    const L = E.createLab(labOf('cciserv-1')), A = E.api, pre = st.e === '1' ? '\nstandby 10 preempt\nstandby 60 preempt' : ''; conf(L, 'rt-siege02', `interface gi0/0/1.10\nstandby version 2\nstandby 10 ip 10.10.10.1\nstandby 60 ipv6 autoconfig${pre}`);
    conf(L, 'rt-siege01', `track 1 interface gi0/0/0 line-protocol\nipv6 route 2001:db8:10:10::/64 2001:db8:10:ff::2 250\ninterface gi0/0/1.10\nstandby version 2\n` + ['10 ip 10.10.10.1', '60 ipv6 autoconfig'].map((x, i) => { const g = x.split(' ')[0]; return `standby ${x}\nstandby ${g} priority ${st.p}\nstandby ${g} preempt${i && st.s === '0' ? '' : `\nstandby ${g} track 1 decrement ${st.d}`}`; }).join('\n'));
    const left = st.p - st.d, r = A.what(L, A.cut('rt-siege01:Gi0/0/0'), M => ({ l: [4, 6].map(f => A.lead(M, 'v10', f)), ok: ['203.0.113.10', '2001:db8:f::10'].map(a => A.can(M, 'caisse-01', a)) })), mv = r.l.map(x => x === 'rt-siege02');
    return { rows: [['Priorité de rt-siege01, lien coupé', left], ['Actif IPv4', r.l[0], mv[0] ? 'ok' : 'ko'], ['Actif IPv6', r.l[1], mv[1] ? 'ok' : 'ko'], ['L\'API répond en IPv4', r.ok[0] ? 'oui' : 'non', r.ok[0] ? 'ok' : 'ko'], ['L\'API répond en IPv6', r.ok[1] ? 'oui' : 'non', r.ok[1] ? 'ok' : 'ko']], got: [...(!mv[0] && !mv[1] ? [0] : []), ...(mv[0] && !mv[1] ? [1] : []), ...(mv[0] && mv[1] ? [2] : [])],
      fb: [mv[0] && mv[1], mv[0] && mv[1] ? `${left} est sous 100, et rt-siege02 a le droit de prendre la place : <b>deux conditions</b>, dans chaque famille.` : mv[0] ? 'L\'IPv4 est sauvée, l\'IPv6 tombe dans un routeur sans sortie. Une caisse qui préfère l\'IPv6 paraîtra <b>lente</b>, pas en panne.' : st.e === '0' ? 'rt-siege01 n\'est plus le meilleur, mais il est toujours vivant. Sans <code>preempt</code>, rt-siege02 attend sa mort.' : `${left} ${left === 100 ? 'égale' : 'dépasse encore'} 100. ${left === 100 ? 'À égalité, personne ne prend la place d\'un actif vivant.' : 'Le suivi a travaillé pour rien.'}`] };
  },
});

// ------------------------------------------------------------ svgap : le chronomètre. Un mécanisme, une panne, une coupure au pire cas
const HTM = (g, t) => t ? `\nstandby ${g} timers ${t}` : '', MECH = {
  ra: { 6: () => ['', ''] }, ra5: { 6: () => ['ipv6 nd reachable-time 5000', 'ipv6 nd reachable-time 5000'] },
  hs: t => ({ 4: () => [HTM(30, t).trim() || 'standby 30 preempt', HTM(30, t).trim() || 'standby 30 preempt'], 6: () => [`standby 63 ipv6 autoconfig\nstandby 63 priority 120\nstandby 63 preempt\nstandby 63 track 1 decrement 30${HTM(63, t)}`, `standby 63 ipv6 autoconfig\nstandby 63 preempt${HTM(63, t)}`] }),
  vr: a => ({ 4: () => [`no standby 30 ip\nvrrp 30 address-family ipv4\naddress 10.60.30.1 primary\npriority 120\ntimers advertise ${a}\ntrack 1 decrement 30`, `no standby 30 ip\nvrrp 30 address-family ipv4\naddress 10.60.30.1 primary\ntimers advertise ${a}`], 6: () => [`vrrp 63 address-family ipv6\naddress fe80::63 primary\npriority 120\ntimers advertise ${a}\ntrack 1 decrement 30`, `vrrp 63 address-family ipv6\naddress fe80::63 primary\ntimers advertise ${a}`] }),
};
const mech = (m, f) => (({ ra: MECH.ra, ra5: MECH.ra5, h: MECH.hs(''), h1: MECH.hs('1 3'), hm: MECH.hs('msec 250 msec 800'), v: MECH.vr(1000), v2: MECH.vr(200) })[m] || {})[f];
W.svgap = (el, o = {}, solve = () => {}) => bench(el, solve, {
  tasks: ['Retrouve la minute perdue de samedi : IPv6, annonces seules, routeur éteint.', 'Toujours en IPv6, et <b>sans</b> passerelle virtuelle, descends sous 20 secondes.', 'Annonces seules, mais rt-stade01 perd seulement son <b>lien opérateur</b>. Que se passe-t-il ?', 'Descends sous <b>une seconde</b>, routeur éteint, dans la famille de ton choix.'],
  ctl: [['f', 'Famille', [[4, 'IPv4'], [6, 'IPv6']]], ['m', 'Mécanisme', [['ra', 'annonces seules'], ['ra5', 'annonces, reachable-time 5 s'], ['h', 'HSRP 3 / 10 s'], ['h1', 'HSRP 1 / 3 s'], ['hm', 'HSRP 250 / 800 ms'], ['v', 'VRRPv3 1 s'], ['v2', 'VRRPv3 200 ms']]], ['c', 'rt-stade01', [['off', 's\'éteint'], ['wan', 'perd son lien opérateur']]]],
  st: { f: 4, m: 'h', c: 'off' },
  run: st => {
    const c = mech(st.m, +st.f); if (!c) return { rows: [['Coupure', 'sans objet']], got: [], fb: [false, 'Les annonces de routeur n\'existent qu\'en IPv6. En IPv4, le poste a <b>une</b> passerelle, écrite ou reçue par DHCP : sans passerelle virtuelle, il ne la quitte jamais.'] };
    const L = E.createLab(labOf('cciserv-7')), A = E.api, [a, b] = c(), v = /^v/.test(st.m) ? 'fhrp version vrrp v3\n' : ''; conf(L, 'rt-stade01', v + 'interface gi0/0/1.30\n' + a); conf(L, 'rt-stade02', v + 'interface gi0/0/1.30\n' + b);
    const ms = A.loss(L, 'cam-01', +st.f === 4 ? '203.0.113.10' : '2001:db8:f::10', st.c === 'off' ? A.down('rt-stade01') : A.cut('rt-stade01:Gi0/0/0')), ra = /^ra/.test(st.m), off = st.c === 'off';
    return { rows: [['Coupure, au pire cas', sec(ms), ms <= 1000 ? 'ok' : 'ko'], ['Qui s\'aperçoit de la panne ?', ra ? off ? 'cam-01, seule' : 'personne' : off ? 'rt-stade02' : 'rt-stade01, par l\'objet 1'], ['L\'adresse de passerelle change', ra && off ? 'oui' : 'non']], got: [...(st.m === 'ra' && off && +st.f === 6 ? [0] : []), ...(ra && off && ms < 20000 ? [1] : []), ...(ra && !off ? [2] : []), ...(off && ms <= 1000 ? [3] : [])],
      fb: [ms <= 1000, ra ? off ? 'cam-01 doit douter de son voisin (45 s au pire, avec 30 s annoncées), attendre 5 s, puis l\'appeler trois fois. Raccourcir <code>reachable-time</code> réduit le doute, pas les 8 s qui suivent.' : 'rt-stade01 est vivant : il répond, il annonce, et il jette tout. <b>Une annonce ne suit aucun objet.</b> Rien ne rétablira le service tout seul.' : off ? /^h/.test(st.m) ? 'HSRP attend le <b>hold time</b> en entier : au pire, le routeur meurt juste après son dernier Hello.' : 'VRRP attend trois annonces, plus une fraction qui dépend de la priorité du remplaçant : (256 − 100) / 256 d\'intervalle.' : 'Le routeur est vivant et le dit lui-même : suivi en une seconde environ, puis un message avec sa priorité baissée. Le hold time ne joue pas.'] };
  },
});

// ------------------------------------------------------------ svra : à qui Léa confie-t-elle ses paquets ? Le choix du poste, refait en direct
W.svra = (el, o = {}, solve = () => {}) => bench(el, solve, {
  tasks: ['Reproduis la panne : Léa choisit rt-bout01, qui n\'a aucune route.', 'Guéris-la <b>sans toucher</b> à rt-bout01, qui garde sa préférence <code>medium</code>.', 'Laisse rt-bout01 en <code>high</code>, et retire-lui pourtant le rôle de passerelle.'],
  ctl: [['b', 'rt-bout01 · router-preference', [['high', 'high'], ['medium', 'medium'], ['low', 'low']]], ['l', 'rt-bout01 · ra lifetime', [[1800, '1800 s'], [0, '0 s']]], ['s', 'Les deux routeurs du siège · router-preference', [['medium', 'medium'], ['high', 'high']]]],
  st: { b: 'medium', l: 1800, s: 'medium' }, log: true,
  run: st => {
    const L = E.createLab(labOf('cciserv-2')), A = E.api; conf(L, 'rt-bout01', `interface gi0/0/1\nipv6 nd router-preference ${st.b}\nipv6 nd ra lifetime ${st.l}`); for (const r of ['rt-siege01', 'rt-siege02']) conf(L, r, `interface gi0/0/1.20\nipv6 nd router-preference ${st.s}`);
    const g = A.gw6(L, 'pc-lea'), ok = A.can(L, 'pc-lea', '2001:db8:f::10'), S = E.session(L, 'pc-lea'), bout = g.d === 'rt-bout01', near = A.can(L, 'pc-lea', '2001:db8:10:20::9');
    return { extra: '<b>quentin@pc-lea:~$ ip -6 route</b>' + esc(E.exec(S, 'ip -6 route').out).replace(/\n/g, '<br>'), rows: [['Passerelle choisie', bout ? 'rt-bout01' : g.d + ' (virtuelle)', bout ? 'ko' : 'ok'], ['L\'API répond en IPv6', ok ? 'oui' : 'non', ok ? 'ok' : 'ko'], ['rt-bout01 joignable par Léa', near ? 'oui' : 'non', near ? 'ok' : 'ko']], got: [...(bout && !ok ? [0] : []), ...(ok && st.b === 'medium' && st.s === 'high' ? [1] : []), ...(ok && st.b === 'high' && +st.l === 0 ? [2] : [])],
      fb: [ok, bout ? st.b === st.s ? 'À préférence égale, le poste <b>garde</b> celui qu\'il utilisait. Baisser rt-bout01 à égalité ne guérit donc pas Léa.' : 'Les trois routeurs répondent : la préférence décide. Personne ne vérifie que rt-bout01 sait aller quelque part.' : +st.l === 0 ? 'Durée de vie nulle : « je connais ce réseau, mais <b>ne passe pas par moi</b> ». Le préfixe reste annoncé, l\'adresse de Léa aussi.' : 'Un routeur préféré l\'emporte. Mais cette parade tient à un mot : si rt-bout01 passe à <code>high</code>, tout recommence.'] };
  },
});

// ------------------------------------------------------------ svnat : quelle adresse verra le serveur ? opts = { lab, rounds: [{ prep?, cut?, from, dst, dp?, show?, o: [adresse source | 'non' | 'perdu'], w }] }
const NATO = { non: 'l\'adresse d\'origine, sans traduction', perdu: 'rien : le paquet n\'arrive pas, ou la réponse se perd' };
W.svnat = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  let L = o.solved === false ? E.createLab(labOf(o.lab)) : solved(labOf(o.lab)); const A = E.api; for (const d of X.devs(L)) d.nat.tr = []; for (const [d, t] of r.prep || []) conf(L, d, t); for (const d of X.devs(L)) d.nat.tr = [];
  const see = M => { const s = A.saw(M, r.from, r.dst, { pr: 'tcp', dp: r.dp || 443 }), h = M.D[r.from]; return s == null ? 'perdu' : s === X.n2ip(X.hip(h).ip) ? 'non' : s; }, v = r.cut ? A.what(L, A.cut(r.cut), see) : see(L), a = r.o.indexOf(v);
  b.classList.add('sv'); b.dataset.a = a; b.innerHTML = `<p class="pickq">${r.p}</p>${r.show ? `<pre class="cfgx">${esc(r.show)}</pre>` : ''}<p class="sv-q">Que voit le serveur comme adresse source ?</p><div class="sv-row">${r.o.map((x, i) => `<button type="button" class="chip" data-i="${i}">${NATO[x] || x}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.e) return; b.dataset.e = 1; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === a) x.classList.add('right'); else if (x === t) x.classList.add('sv-bad'); }); done(+t.dataset.i === a, r.w); });
}, solve, o.intro || 'La réponse est calculée par le routeur simulé. Déroule : route, interface de sortie, règle, VRF.');

// ------------------------------------------------------------ svvasi : la porte entre deux VRF. Trois réglages, une traduction qui revient
W.svvasi = (el, o = {}, solve = () => {}) => bench(el, solve, {
  tasks: ['Le paquet arrive chez pay-01 avec son adresse <code>10.50…</code> : l\'erreur à ne pas livrer.', 'pay-01 reçoit la demande, bien traduite, mais sa réponse se perd.', 'club-01 paie, vu depuis 10.99.50.1.'],
  ctl: [['n', 'ip nat outside', [['v', 'sur vasileft1'], ['p', 'sur Gi0/0/1.70 (BILLET)']]], ['r', 'BILLET connaît 10.99.50.0/28', [['1', 'oui, par la porte'], ['0', 'non']]], ['k', 'BILLET connaît 10.50.1.0/24', [['0', 'non'], ['1', 'oui, par la porte']]]],
  st: { n: 'p', r: '0', k: '0' },
  run: st => {
    const L = solved(labOf('cciserv-6')), A = E.api; conf(L, 'rt-siege01', [st.n === 'p' ? 'interface vasileft1\nno ip nat outside\ninterface gi0/0/1.70\nip nat outside' : '', st.r === '0' ? 'no ip route vrf BILLET 10.99.50.0 255.255.255.240' : '', st.k === '1' ? 'ip route vrf BILLET 10.50.1.0 255.255.255.0 vasiright1 172.16.50.1' : ''].filter(Boolean).join('\n') || 'exit'); for (const d of X.devs(L)) d.nat.tr = [];
    const f = A.can(L, 'club-01', '10.70.1.10', { pr: 'tcp', dp: 443 }), w = X.quietly(L, () => X.send4(L, 'club-01', { s: X.ip2n('10.50.1.20'), d: X.ip2n('10.70.1.10'), pr: 'tcp', sp: 50001, dp: 443 })), seen = w.ok ? X.n2ip(w.p.s) : null, raw = seen === '10.50.1.20';
    return { rows: [['pay-01 voit', seen || 'rien', seen && !raw ? 'ok' : 'ko'], ['La réponse revient', f ? 'oui' : 'non', f ? 'ok' : 'ko']], got: [...(raw ? [0] : []), ...(!raw && !f ? [1] : []), ...(!raw && f ? [2] : [])],
      fb: [f && !raw, raw ? f ? 'Tout « marche », et l\'exigence est violée : BILLET voit les adresses des Embruns. Le jour où Ondalis arrivera avec le même plan, il sera trop tard.' : 'Le paquet est entré par une interface <code>inside</code> des Embruns et sorti par <code>vasileft1</code>, sans rôle : aucune frontière de NAT franchie. Marquer l\'interface de BILLET n\'y change rien, car ce second passage arrive par <code>vasiright1</code>, qui n\'est pas <code>inside</code>.' : f ? 'La traduction se fait à la sortie de la VRF EMBRUNS, <b>avant</b> la porte. BILLET ne connaît que 10.99.50.0/28, et sait par où répondre.' : 'La demande arrive chez pay-01. Il répond à 10.99.50.1… et la VRF BILLET n\'a pas de route vers cette plage. Une adresse traduite doit être <b>routée</b> par ceux qui la reçoivent.'] };
  },
});

// ------------------------------------------------------------ svptp : dimensionner une chaîne PTP. Des messages à compter, des files à corriger
W.svptp = (el, o = {}, solve = () => {}) => bench(el, solve, {
  tasks: ['Avec des commutateurs ordinaires et 120 caméras, regarde les deux défauts à la fois.', 'Corrige les files <b>sans</b> soulager le grandmaster.', 'Corrige les files <b>et</b> fais tomber la charge du grandmaster sous 100 messages par seconde, avec 120 caméras.'],
  ctl: [['t', 'Commutateurs', [['n', 'ordinaires'], ['tc', 'transparent clock'], ['bc', 'boundary clock']]], ['n', 'Caméras, réparties sur 6 commutateurs d\'accès', [[24, '24'], [120, '120']]], ['r', 'Delay_Req par seconde et par horloge', [[1, '1'], [8, '8']]]],
  st: { t: 'tc', n: 24, r: 1 },
  run: st => {
    const n = +st.n, r = +st.r, bc = st.t === 'bc', load = (bc ? 1 : n) * r, bad = st.t === 'n' ? 2 : 0; // cœur puis accès : le grandmaster est branché sur le cœur, seul boundary clock qui l'interroge
    return { rows: [['Horloges qui interrogent le grandmaster', bc ? '1 (le cœur)' : n], ['Delay_Req reçus par le grandmaster', load + ' / s', load < 100 ? 'ok' : 'ko'], ['Traversées de file non corrigées', bad, bad ? 'ko' : 'ok'], ['Une caméra se cale sur', bc ? 'son commutateur d\'accès' : 'le grandmaster']], got: [...(st.t === 'n' && n === 120 ? [0] : []), ...(st.t === 'tc' ? [1] : []), ...(bc && n === 120 ? [2] : [])],
      fb: [!bad && load < 100, st.t === 'n' ? 'Un commutateur ordinaire transporte PTP comme n\'importe quel paquet : le temps passé dans ses files varie avec la charge, et <b>personne ne le dit</b> à la caméra.' : st.t === 'tc' ? 'Le transparent clock écrit dans le message le temps qu\'il l\'a gardé. La mesure est juste. Mais chaque caméra parle toujours au grandmaster : la charge croît avec leur nombre.' : 'Chaque boundary clock est esclave d\'un côté et maître de l\'autre. Le grandmaster ne parle qu\'au cœur. En échange, chaque étage est une <b>horloge de plus</b> dont la qualité compte.'] };
  },
});
})(typeof window !== 'undefined' ? window : globalThis);

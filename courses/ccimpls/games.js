/* Uptime — cours CCIE « MPLS et L3VPN dual-stack » : mini-jeux propres au cours.
   Les verdicts sont recalculés par le modèle du simulateur (G.CMPL) : chaque clic modifie un vrai réseau et relit ses tables.
   Les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.CMPL, E = G.ENGINE, LABS = G.LABS, A = E.api;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
// Réseau d'une mission, une fois résolue : calculé une seule fois, puis recopié
const SNAP = {};
const solved = lab => { if (!SNAP[lab.id]) { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); for (const r of Object.values(L.R)) { r.log = []; r.ev = []; } SNAP[lab.id] = E.snapshot(L); } return E.restore(lab, SNAP[lab.id]); };
const tune = (id, fn) => { const L = solved(labOf(id)); L.quiet = true; fn(L); NS.compute(L); L.quiet = false; return L; };
const goals = g => `<ol class="l3v-tasks">${g.map((t, i) => `<li data-t="${i}"><span class="l3v-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;

// ------------------------------------------------------------ l3vterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api) }], win? }
W.l3vterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false);
  for (const [r, t] of o.prep || []) play(L, r, t);
  L.st.cnt = {}; for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; r.ev = []; }
  let won = false; const T = {};
  el.innerHTML = `<div class="game l3v l3v-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="l3v-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="l3v-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, A); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const mount = $(el, '.l3v-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: check, onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="l3v-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; check(); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ l3vspot : trouver dans une sortie la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.l3vspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const Y = [].concat(r.a); b.classList.add('l3v'); b.dataset.a = Y[0];
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="l3v-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="l3v-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (Y.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(Y.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ l3vtrip : le voyage d'un paquet, IPv4 ou IPv6, saut par saut
// opts = { lab, trips: [{ n, from: [routeur, source, destination] }], notes: { routeur: texte }, win }
const stackT = l => l.map((x, i) => `<span class="l3v-lb ${i === l.length - 1 && l.length > 1 ? 'v' : ''}">${x}</span>`).join('');
W.l3vtrip = (el, o = {}, solve = () => {}) => {
  const L = solved(labOf(o.lab)), T = o.trips.map(t => { const [r0, s, d] = t.from, w = NS.walk(L, r0, '', { src: NS.ip2n(s), dst: NS.ip2n(d) }); return { ...t, s, d, H: [{ r: r0, lab: [] }, ...w.hops], seen: false }; }); let k = 0, n = 0, won = false;
  el.innerHTML = `<div class="game l3v"><div class="l3v-tabs" role="group" aria-label="Paquet">${T.map((t, i) => `<button type="button" class="btn ghost sm" data-n="${i}">${t.n}</button>`).join('')}</div><div class="l3v-line"></div><div class="l3v-env" aria-live="polite"></div><div class="l3v-row"><button type="button" class="btn ghost sm" data-go="-1">Saut précédent</button><button type="button" class="btn sm" data-go="1">Saut suivant</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const t = T[n], S = t.H, s = S[k], x = S[k + 1], a = s.lab.length, b = x ? x.lab.length : 0; el.querySelectorAll('[data-n]').forEach(z => { const y = +z.dataset.n === n; z.classList.toggle('on', y); z.setAttribute('aria-pressed', y); });
    $(el, '.l3v-line').innerHTML = S.map((z, i) => `<div class="l3v-st ${i === k ? 'on' : i < k ? 'done' : ''}"><b>${esc(z.r)}</b></div>`).join('');
    const box = (cap, l) => `<div class="l3v-pk"><span class="l3v-cap">${cap}</span><div class="l3v-stack">${stackT(l)}<span class="l3v-ipb">${esc(t.s)} → ${esc(t.d)}</span></div></div>`; $(el, '.l3v-env').innerHTML = box(`Reçu par ${esc(s.r)}`, s.lab) + (x ? box(`Envoyé vers ${esc(x.r)}`, x.lab) : '');
    el.querySelector('[data-go="-1"]').disabled = k === 0; el.querySelector('[data-go="1"]').disabled = k === S.length - 1; const act = !x ? 'Arrivé' : b > a ? 'Il ajoute deux étiquettes (push)' : b < a ? 'Il retire l\'étiquette du dessus (pop)' : a ? `Il échange ${s.lab[0]} contre ${x.lab[0]} (swap)` : 'Il route en IP';
    if (k === S.length - 1) t.seen = true; const left = T.filter(z => !z.seen).length; fb(el, true, `<b>${esc(s.r)}</b> : ${act}. ${(o.notes || {})[s.r] || ''}${k === S.length - 1 && left ? ' <b>Suis maintenant l\'autre paquet.</b>' : ''}`); if (!won && !left) { won = true; fb(el, true, o.win || ''); solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-go]'), t = e.target.closest('[data-n]'); if (t) { n = +t.dataset.n; k = 0; return draw(); } if (!b || b.disabled) return; k = Math.max(0, Math.min(T[n].H.length - 1, k + +b.dataset.go)); draw(); }); draw();
};

// ------------------------------------------------------------ l3vetage : quel étage est tombé ? opts.rounds = [{ prep: [[routeur, commandes]], on, cmd, a, w }]
const FLOORS = ['IGP du cœur', 'LDP et LSP', 'MP-BGP entre PE', 'VRF et route targets', 'PE-CE'];
W.l3vetage = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = solved(labOf(o.lab)); for (const [n, t] of r.prep) play(L, n, 'configure terminal\n' + t + '\nend'); const S = E.session(L, r.on); S.mode = 'priv'; const out = r.cmd.split('\n').map(c => `${r.on}# ${c}\n${E.exec(S, c).out || ''}`).join('\n').replace(/\nCodes:[\s\S]*?\n\n/g, '\n').replace(/\n{2,}/g, '\n');
  b.classList.add('l3v'); b.dataset.a = r.a; b.innerHTML = `<p class="pickq">${r.p || 'PC-1 et SRV-ST ne se joignent plus. Quel étage regarder en premier ?'}</p><pre class="cfgx l3v-tbl">${esc(out)}</pre><div class="l3v-row">${FLOORS.map((t, i) => `<button type="button" class="chip" data-i="${i}">${t}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.e) return; b.dataset.e = 1; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('l3v-bad'); }); done(+t.dataset.i === r.a, r.w); });
}, solve, o.intro || 'Une panne, une sortie, cinq étages. Désigne celui qui est tombé.');

// ------------------------------------------------------------ bancs d'essai : des interrupteurs, un vrai réseau, des constats à provoquer
const bench = (el, { goals: g, toggles, st, make, read, win, title, cfg }, solve) => {
  const got = g.map(() => false); let won = false;
  el.innerHTML = `<div class="game l3v">${goals(g)}<div class="l3v-two"><div class="l3v-card"><h5>${title}</h5>${toggles.map(([h, l]) => `<h5 class="l3v-h">${h}</h5>${l[0] === 'range' ? `<label class="l3v-rng"><input type="range" min="${l[2]}" max="${l[3]}" step="${l[4]}" value="${st[l[1]]}" data-r="${l[1]}" aria-label="${h}"><output></output></label>` : `<div class="l3v-row">${l.map(([k, v, t]) => `<button type="button" class="btn ghost sm" data-k="${k}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div>`}`).join('')}<pre class="l3v-cfg"></pre></div><div class="l3v-res" aria-live="polite"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const R = read(make(st), st); el.querySelectorAll('[data-k]').forEach(b => { const y = String(st[b.dataset.k]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); el.querySelectorAll('[data-r]').forEach(i => { i.nextElementSibling.textContent = st[i.dataset.r]; });
    $(el, '.l3v-cfg').textContent = cfg(st); $(el, '.l3v-res').innerHTML = R.html; R.goals.forEach((y, i) => { if (y) got[i] = true; }); g.forEach((_, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', got[i]));
    if (got.every(Boolean)) { if (!won) { won = true; solve(); } fb(el, true, `<b>Tout est constaté.</b> ${win}`); } else fb(el, true, R.say || 'Change un réglage et lis ce que le réseau répond.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const { k, v } = b.dataset; st[k] = v === 'true' ? st[k] !== true : /^\d+$/.test(v) ? +v : v; draw(); });
  el.addEventListener('input', e => { const k = e.target.dataset.r; if (k) { st[k] = +e.target.value; draw(); } }); draw();
};
const tbl = (h, rows) => `<div class="l3v-scroll"><table class="l3v-tab"><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => Array.isArray(c) ? `<td class="${c[1] ? 'y' : 'n'}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const nbV = (L, n, v, ip, t = v) => L.R[n].bgp.vrf[t].nb[NS.n2ip(NS.ip2n(ip))];
const code = x => `<code>${esc(x)}</code>`;

// Le site à deux portes : as-override, site of origin
W.l3vsoo = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Aux deux portes du siège', st: { ov: true, s1: false, s3: false },
  goals: ['Aucun SoO : le trafic entre les deux bâtiments <b>fait le tour par Ondalis</b>.', 'Marque <b>une seule</b> porte : le détour est toujours là.', 'Marque les <b>deux</b> portes : le trafic reste dans le site, et le stade joint les deux bâtiments.', 'Retire tout SoO <b>et</b> <code>as-override</code> : plus de détour, mais le siège a perdu le stade.'],
  toggles: [['PE1, vers CE-S1', [['s1', 'true', 'soo 64500:1']]], ['PE3, vers CE-S2', [['s3', 'true', 'soo 64500:1']]], ['Aux deux portes', [['ov', 'true', 'as-override']]]],
  cfg: st => `! PE1${st.ov ? '\nneighbor 172.16.1.2 as-override' : ''}${st.s1 ? '\nneighbor 172.16.1.2 soo 64500:1' : ''}\n! PE3${st.ov ? '\nneighbor 172.16.3.2 as-override' : ''}${st.s3 ? '\nneighbor 172.16.3.2 soo 64500:1' : ''}`,
  make: st => tune('ccimpls-3', L => { const y = nbV(L, 'PE1', 'AURORA', '172.16.1.2'); y.soo = st.s1 ? '64500:1' : null; y.aso = st.ov; const x = nbV(L, 'PE3', 'AURORA', '172.16.3.2'); x.soo = st.s3 ? '64500:1' : null; x.aso = st.ov; }),
  read: (L, st) => { const e = A.rib(L, 'CE-S2', '', '10.1.10.0/24'), p = A.path(L, 'PC-1', 'SRV-2'), q = A.path(L, 'SRV-2', 'PC-1'), tour = [...p, ...q].some(r => /^PE/.test(r)), far = !!A.rib(L, 'CE-S2', '', '10.2.10.0/24') && A.rib(L, 'CE-S2', '', '10.2.10.0/24').ad === 20, n = +st.s1 + +st.s3, ok = A.host(L, 'SRV-ST', 'PC-1') && A.host(L, 'SRV-ST', 'SRV-2'); return { html: `<h5>Chez CE-S2, vers le bâtiment 1</h5>${tbl(['Réseau', 'Appris par', 'Distance'], [[code('10.1.10.0/24'), e.code === 'B' ? 'eBGP, rendu par PE3' : 'OSPF, liaison interne', [String(e.ad), e.ad !== 20]]])}<h5 class="l3v-h">Trajet SRV-2 vers PC-1</h5><p>${q.map(esc).join(' → ')}</p>${tbl(['Constat', ''], [['Le trafic interne reste dans le site', [tour ? 'non' : 'oui', !tour]], ['CE-S2 apprend le stade par PE3', [far ? 'oui' : 'non', far]], ['Le stade joint les deux bâtiments', [ok ? 'oui' : 'non', ok]]])}`, goals: [st.ov && !n && tour, st.ov && n === 1 && tour, st.ov && n === 2 && !tour && ok, !st.ov && !n && !tour && !far] }; },
  win: 'Le SoO se <b>pose</b> à l\'entrée d\'une porte et se <b>vérifie</b> à la sortie de l\'autre. Une porte non marquée, et la protection n\'existe pas.',
}, solve);

// Le route reflector devant un site à deux portes : RD, local-preference, best external
W.l3vrd = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Sur PE3, la seconde porte', st: { rd: 'same', lp: false, bx: false },
  goals: ['Même RD que PE1 : RR1 a deux routes, PE2 n\'en reçoit <b>qu\'une</b>.', 'Un RD par PE : PE2 a ses <b>deux</b> chemins.', 'Fais de PE1 la porte principale, avec la local-preference seule : le second chemin <b>disparaît</b> encore.', 'Garde PE1 principal <b>et</b> retrouve les deux chemins sur PE2.'],
  toggles: [['RD de la VRF', [['rd', 'same', '64500:10, comme PE1'], ['rd', 'uniq', '64500:103']]], ['Préférence', [['lp', 'true', 'local-preference 90']]], ['Annonce', [['bx', 'true', 'bgp advertise-best-external']]]],
  cfg: st => `vrf definition AURORA\n rd 64500:${st.rd === 'same' ? 10 : 103}\nrouter bgp 64500\n address-family ipv4 vrf AURORA${st.bx ? '\n  bgp advertise-best-external' : ''}${st.lp ? '\n  neighbor 172.16.3.2 route-map PORTE2 in' : ''}`,
  make: st => tune('ccimpls-3', L => { const r = L.R.PE3; r.vrf.AURORA.rd = st.rd === 'same' ? '64500:10' : '64500:103'; for (const t of ['AURORA', 'AURORA~6']) { const x = r.bgp.vrf[t]; x.bx = st.bx; Object.values(x.nb)[0].rmi = st.lp ? 'PORTE2' : null; } }),
  read: (L, st) => { const P = '10.1.0.0/16', nm = q => ({ '10.255.0.1': 'PE1', '10.255.0.3': 'PE3' }[NS.n2ip(q.nh)]), rr = A.vpnIn(L, 'RR1', 4).filter(q => NS.pk(q.p, q.m) === P), l = A.paths(L, 'PE2', 'AURORA', P), b = A.best(L, 'PE2', 'AURORA', P); return { html: `<h5>${code(P)} chez RR1</h5>${tbl(['RD', 'Porte', 'LocPrf'], rr.map(q => [code(q.rd), nm(q), String(q.lp)]))}<h5 class="l3v-h">Le même, chez PE2</h5>${tbl(['Porte', 'LocPrf', 'État'], l.map(q => [nm(q), String(q.lp), [q.nh === b.nh ? 'élu' : 'prêt', q.nh === b.nh]]))}<p>${l.length === 2 ? 'Si la porte élue tombe, PE2 a déjà l\'autre.' : rr.length === 2 ? 'RR1 connaît les deux routes, mais n\'en transmet qu\'une par RD et par préfixe.' : 'PE3 préfère la route de PE1 : il n\'annonce plus la sienne.'}</p>`, goals: [st.rd === 'same' && rr.length === 2 && l.length === 1, st.rd === 'uniq' && l.length === 2 && !st.lp, st.lp && !st.bx && l.length === 1, st.lp && l.length === 2 && nm(b) === 'PE1'] }; },
  win: 'Deux obstacles différents : le reflector cache un chemin quand le RD est le même ; le PE se tait quand il préfère l\'autre.',
}, solve);

// allowas-in et as-override, dans un hub and spoke
W.l3vloop = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Autour de CE-HUB', st: { ov: false, n: 0, ce: false },
  goals: ['Rien : CE-HUB <b>refuse</b> le réseau du stade, il y lit son propre AS.', '<code>as-override</code> et <code>allowas-in 1</code> : CE-HUB accepte, mais PE1 refuse le retour.', '<code>as-override</code> et <code>allowas-in 2</code> : la boutique joint le stade.', 'Sans <code>as-override</code>, avec <code>allowas-in</code> chez CE-HUB : <b>1</b> suffit sur PE1. Prouve-le.'],
  toggles: [['PE1, lien 1 (vers le siège)', [['ov', 'true', 'as-override']]], ['CE-HUB', [['ce', 'true', 'allowas-in 1']]], ['PE1, lien 2 (retour du siège)', [['n', '0', 'rien'], ['n', '1', 'allowas-in 1'], ['n', '2', 'allowas-in 2']]]],
  cfg: st => `! PE1, vrf MONTE${st.ov ? '\nneighbor 172.16.1.2 as-override' : ''}\n! CE-HUB${st.ce ? '\nneighbor 172.16.1.1 allowas-in 1' : ''}\n! PE1, vrf DESCEND${st.n ? `\nneighbor 172.16.4.2 allowas-in ${st.n}` : ''}`,
  make: st => tune('ccimpls-4', L => { nbV(L, 'PE1', 'MONTE', '172.16.1.2').aso = st.ov; nbV(L, 'PE1', 'DESCEND', '172.16.4.2').aai = st.n; L.R['CE-HUB'].bgp.nb['172.16.1.1'].aai = st.ce ? 1 : 0; }),
  read: (L, st) => { const P = '10.2.10.0/24', h = A.best(L, 'CE-HUB', '', P), b = A.best(L, 'PE1', 'DESCEND', P), back = h ? [65001, ...h.as] : null, k = back ? back.filter(x => x === 64500).length : 0, ok = A.host(L, 'CAISSE-3', 'SRV-ST') && A.host(L, 'SRV-ST', 'CAISSE-3'); return { html: `<h5>Le réseau du stade, ${code(P)}</h5>${tbl(['Étape', 'AS_PATH reçu', 'Verdict'], [['CE-HUB, par le lien 1', code(st.ov ? '64500 64500' : '64500 65001'), [h ? 'gardé' : 'refusé', !!h]], ['PE1, par le lien 2', back ? code(back.join(' ')) : 'rien reçu', back ? [b ? 'gardé' : 'refusé', !!b] : '']])}<p>${back ? `PE1 lit son AS <b>${k} fois</b> dans ce chemin.` : 'CE-HUB n\'a rien à renvoyer.'}</p>${tbl(['Test', ''], [['La boutique joint le stade', [ok ? 'oui' : 'non', ok]]])}`, goals: [!st.ov && !st.ce && !h, st.ov && st.n === 1 && !!h && !b, st.ov && st.n === 2 && ok, !st.ov && st.ce && st.n === 1 && ok] }; },
  win: '<code>as-override</code> ne supprime pas une occurrence : il la <b>remplace</b> par l\'AS de l\'opérateur. Le compteur d\'<code>allowas-in</code> doit suivre.',
}, solve);

// La taille des paquets, deux étiquettes, deux familles
W.l3vmtu = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Un paquet du siège vers le stade', st: { len: 1400, mtu: 1500, f: 'v4' },
  goals: ['Cœur à 1500, IPv4 <b>sans</b> bit DF : fais passer 1500 octets, et vois ce que ça coûte.', 'Même taille, en <b>IPv6</b> : lis qui refuse.', 'Cœur à 1500 : trouve le plus gros paquet IPv6 qui passe.', 'Trouve la <b>plus petite</b> MTU du cœur qui laisse passer 1500 octets en IPv6.'],
  toggles: [['Taille du paquet IP, en octets', ['range', 'len', 1400, 1500, 4]], ['MTU des liens du cœur', [['mtu', '1500', '1500'], ['mtu', '1504', '1504'], ['mtu', '1508', '1508'], ['mtu', '9000', '9000']]], ['Famille', [['f', 'v4', 'IPv4'], ['f', 'v4df', 'IPv4, bit DF'], ['f', 'v6', 'IPv6']]]],
  cfg: st => `interface GigabitEthernet0/0/0\n mtu ${st.mtu}\n mpls ip\n! paquet étiqueté : ${st.len} + 2 x 4 = ${st.len + 8} octets`,
  make: st => tune('ccimpls-1', L => { for (const n of ['PE1', 'P1', 'P2', 'P4', 'PE2']) for (const i of Object.values(L.R[n].ifs)) if (i.mtu) i.mtu = st.mtu; }),
  read: (L, st) => { const f = st.f === 'v6' ? 6 : 4, w = NS.hostWalk(L, 'PC-1', 'SRV-ST', { f, len: st.len, df: st.f !== 'v4' }), big = st.len + 8 > st.mtu, frag = big && w.ok; return { html: `${tbl(['Mesure', 'Octets'], [['Paquet IP', String(st.len)], ['Avec le label de VPN et le label de transport', String(st.len + 8)], ['Place sur le premier lien du cœur', [String(st.mtu), !big]]])}<p>${frag ? '<b>Il passe, en morceaux.</b> PE1 fragmente l\'IPv4 : deux paquets, deux fois plus de travail, et une perte double.' : w.ok ? '<b>Il passe entier.</b>' : `<b>Refusé par ${esc(w.at)}.</b> ${f === 6 ? `En IPv6, un routeur ne fragmente jamais. Il renvoie « Packet Too Big », taille admise ${w.lim}.` : `Le bit DF interdit de fragmenter. Il renvoie « fragmentation needed », taille admise ${w.lim}.`}`}</p>`, goals: [st.f === 'v4' && st.len === 1500 && st.mtu === 1500 && frag, st.f === 'v6' && st.len === 1500 && st.mtu === 1500 && !w.ok, st.f === 'v6' && st.len === 1492 && st.mtu === 1500 && w.ok, st.f === 'v6' && st.len === 1500 && st.mtu === 1508 && w.ok] }; },
  win: '1500 + 4 + 4 = <b>1508</b>. En IPv4, le défaut se cache sous la fragmentation ; en IPv6, il se voit tout de suite, ou jamais si un pare-feu jette le message ICMPv6.',
}, solve);

// ------------------------------------------------------------ l3vdesign : le bureau du concepteur
// opts = { docs: [{ t, b }], rounds: [{ q, o: [], a, w }] } ; les documents restent consultables, une décision validée ne se change plus
W.l3vdesign = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, good = 0; el.innerHTML = `<div class="game l3v"><div class="l3v-desk"><div class="l3v-docs"><div class="l3v-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" class="btn ghost sm" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="l3v-doc" tabindex="0"></div></div><div class="l3v-dec"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const doc = i => { $(el, '.l3v-doc').innerHTML = o.docs[i].b; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = R[k]; $(el, '.l3v-dec').innerHTML = `<p class="l3v-n">Décision ${k + 1} sur ${R.length}</p><p class="pickq">${r.q}</p><div class="l3v-opts">${r.o.map((t, i) => `<button type="button" data-i="${i}"><b>${'ABCD'[i]}</b><span>${t}</span></button>`).join('')}</div>`; $(el, '.l3v-dec').dataset.a = r.a; fb(el, true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'), t = e.target.closest('[data-i]'), n = e.target.closest('[data-next]'); if (d) return doc(+d.dataset.d); if (n) { k++; return ask(); } if (!t || t.disabled) return;
    const r = R[k], y = +t.dataset.i === r.a; if (y) good++; el.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('l3v-bad'); });
    if (k + 1 < R.length) { fb(el, y, r.w); $(el, '.l3v-dec').insertAdjacentHTML('beforeend', '<button type="button" class="btn" data-next>Décision suivante</button>'); } else { fb(el, y, `${r.w}<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${R.length}.</b>`); solve(); }
  });
  doc(0); ask();
};
})(typeof window !== 'undefined' ? window : globalThis);

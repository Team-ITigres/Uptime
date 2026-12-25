/* Uptime — cours ENARSI « DHCP IPv4 et IPv6 » : mini-jeux propres au cours.
   Les verdicts sont recalculés par le modèle du simulateur (G.DHC) : baux, relais, options, annonces. Les réponses se
   comparent par index ou identifiant, jamais par libellé affiché (la typographie de l'application change les espaces). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.DHC, E = X.E, LABS = X.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); if (S.kind === 'ios') S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); return S; };
const conf = (L, r, text) => play(L, r, 'configure terminal\n' + text + '\nend');
const solved = lab => { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); return L; };
const clean = L => { L.ev = []; for (const r of Object.values(L.R)) r.out.length = 0; for (const d of X.devs(L)) d.dbg = {}; return L; };
const goals = T => `<ol class="dh-tasks">${T.map((t, i) => `<li data-t="${i}"><span class="dh-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
const seg = (id, lab, opts) => `<div class="dh-f"><span class="dh-l" id="dh-${id}">${lab}</span><div class="dh-seg" role="group" aria-labelledby="dh-${id}">${opts.map(([v, t]) => `<button type="button" class="btn ghost sm" data-f="${id}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`;
const press = (el, st) => el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
const tickOff = (el, got) => got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));
const dl = R => `<dl class="dh-dl">${R.map(([a, b, c]) => `<dt>${a}</dt><dd class="${c || ''}">${b}</dd>`).join('')}</dl>`;

// ------------------------------------------------------------ dhterm : de vrais équipements dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[équipement, commandes]], tabs: [équipements], tasks: [{ t, c(L, api, ran) }], win? }
W.dhterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false); for (const [r, t] of o.prep || []) play(L, r, t); clean(L);
  let won = false; const T = {}; el.innerHTML = `<div class="game dh dh-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="dh-tabs" role="group" aria-label="Équipement">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="dh-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  // les commandes réellement comprises sont relues dans le journal du simulateur, mots complets
  const ran = (re, r) => L.ev.some(e => e.k === 'cmd' && (!r || e.d === r) && re.test(e.cmd)) || log.some(x => (!r || x.r === r) && re.test(x.l));
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api, ran); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const on = r => l => { if (!X.isDev(L.D[r])) log.push({ r, l: String(typeof l === 'string' ? l : '').trim().replace(/\s+/g, ' ') }); for (const k of tabs) if (T[k] && T[k].flush) T[k].flush(); check(); };
  const mount = $(el, '.dh-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: X.isDev(L.D[r]) ? `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.` : `${r} : poste Debian simulé. « help » liste les outils.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="dh-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  // le temps passe aussi dans la leçon : les clients sans bail reviennent demander, et les debugs parlent
  const tm = setInterval(() => { if (!el.isConnected) return clearInterval(tm); if (E.tick(L, 1000)) { for (const k of tabs) if (T[k].flush) T[k].flush(); check(); } }, 1000);
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ dhspot : trouver dans une sortie réelle la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.dhspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('dh');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="dh-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="dh-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(A.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ dhfull : remplir un pool. Taille, durée du bail, visiteurs par jour
W.dhfull = (el, o = {}, solve = () => {}) => {
  const st = { m: 27, l: 24 }, H = [1, 4, 12, 24, 72, 192], N = { 1: '1 h', 4: '4 h', 12: '12 h', 24: '1 jour', 72: '3 jours', 192: '8 jours' }; let v = 8, won = false; const got = [false, false, false];
  el.innerHTML = `<div class="game dh">${goals(['Reproduis la panne : un /27, un bail de 8 jours, et trouve <b>quel jour</b> le pool déborde avec 12 visiteurs par jour.', 'Sans agrandir le réseau (/27), règle le bail pour tenir <b>25 visiteurs</b> par jour, toute la quinzaine.', 'Garde le bail de 8 jours et <b>40 visiteurs</b> par jour : quel masque suffit ?'])}<div class="dh-bench"><div class="dh-card">${seg('m', 'Taille du réseau', [[27, '/27'], [26, '/26'], [24, '/24'], [23, '/23']])}${seg('l', 'Durée du bail', H.map(h => [h, N[h]]))}<label class="dh-f"><span class="dh-l">Nouveaux visiteurs par jour : <b class="dh-n"></b></span><input type="range" min="5" max="60" step="1" value="8" aria-label="Visiteurs par jour"></label></div><div><div class="dh-days" role="img" aria-label="Adresses prêtées, jour par jour"></div><p class="dh-cap">Adresses prêtées à la fin de chaque journée, du jour 1 au jour 14</p><div class="dh-res"></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    press(el, st); $(el, '.dh-n').textContent = v; const cap = 2 ** (32 - st.m) - 3, keep = Math.max(1, Math.ceil(st.l / 24)), per = st.l < 12 ? Math.ceil(v * Math.min(1, st.l / 12 * 1.2)) : v, day = Array.from({ length: 14 }, (_, d) => per * Math.min(d + 1, keep)), ko = day.findIndex(x => x > cap), top = Math.max(cap * 1.15, ...day.map(x => Math.min(x, cap * 1.6)));
    $(el, '.dh-days').innerHTML = day.map(x => `<i class="${x > cap ? 'full' : ''}" style="height:${Math.min(100, x / top * 100).toFixed(1)}%"></i>`).join('') + `<span style="bottom:${(cap / top * 100).toFixed(1)}%">${cap} adresses</span>`;
    $(el, '.dh-res').innerHTML = dl([['Adresses à prêter', cap], ['Une adresse reste prise', N[st.l]], ['Au plus fort de la quinzaine', Math.max(...day), ko < 0 ? 'ok' : 'ko'], ['Premier refus', ko < 0 ? 'aucun' : 'jour ' + (ko + 1), ko < 0 ? 'ok' : 'ko']]);
    if (st.m === 27 && st.l === 192 && v === 12 && ko >= 0) got[0] = true; if (st.m === 27 && v === 25 && ko < 0) got[1] = true; if (st.l === 192 && v === 40 && ko < 0) got[2] = true; tickOff(el, got);
    fb(el, true, ko < 0 ? `Le pool tient : au plus ${Math.max(...day)} baux en même temps pour ${cap} adresses.${st.l < 4 ? ' Mais un bail très court fait beaucoup parler les clients : ils renouvellent à la moitié.' : ''}` : `Le jour ${ko + 1}, il faudrait ${day[ko]} adresses. Les visiteurs des jours précédents sont partis, leurs baux <b>non</b> : le serveur garde l'adresse jusqu'à l'échéance.`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  $(el, 'input').addEventListener('input', e => { v = +e.target.value; draw(); }); el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = +b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dhlife : la vie d'un bail. Avance l'heure, coupe le serveur, regarde le client
W.dhlife = (el, o = {}, solve = () => {}) => {
  const st = { l: 8, s: '1' }; let p = 0, won = false; const got = [false, false, false], T = h => h >= 24 ? `${Math.floor(h / 24)} j ${Math.round(h % 24)} h` : `${Math.floor(h)} h ${String(Math.round(h % 1 * 60) % 60).padStart(2, '0')}`;
  el.innerHTML = `<div class="game dh">${goals(['Serveur en marche, avance jusqu\'à la <b>moitié</b> du bail : que fait le client ?', 'Coupe le serveur et avance jusqu\'à la phase <b>Rebinding</b> : à qui s\'adresse-t-il maintenant ?', 'Laisse-le coupé jusqu\'au bout. À quel moment l\'utilisateur s\'en aperçoit-il ?'])}<div class="dh-bench"><div class="dh-card">${seg('l', 'Durée du bail', [[1, '1 h'], [8, '8 h'], [24, '1 jour'], [192, '8 jours']])}${seg('s', 'Le serveur DHCP', [['1', 'répond'], ['0', 'est coupé']])}<label class="dh-f"><span class="dh-l">Temps écoulé : <b class="dh-n"></b></span><input type="range" min="0" max="110" value="0" aria-label="Temps écoulé, en pour cent du bail"></label></div><div><svg viewBox="0 0 420 92" class="dh-svg" role="img" aria-label="Frise du bail"></svg><div class="dh-res"></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    press(el, st); const L = +st.l, up = st.s === '1', q = up && p >= 50 ? 50 : p, ph = up ? (p >= 50 ? 'new' : 'bound') : p < 50 ? 'bound' : p < 87.5 ? 'renew' : p < 100 ? 'rebind' : 'dead', x = v => 10 + v * 3.6; $(el, '.dh-n').textContent = T(L * p / 100);
    $(el, 'svg').innerHTML = `<rect x="10" y="34" width="180" height="20" class="vs"/><rect x="190" y="34" width="135" height="20" class="dh-p1"/><rect x="325" y="34" width="45" height="20" class="dh-p2"/><text x="190" y="26">T1 · 50 %</text><text x="312" y="26">T2 · 87,5 %</text><text x="385" y="72">fin</text><text x="190" y="72" class="s">${T(L * .5)}</text><text x="312" y="72" class="s">${T(L * .875)}</text><circle cx="${x(q)}" cy="44" r="9" class="hb"/>`;
    $(el, '.dh-res').innerHTML = dl([['État du client', { bound: 'Bound', new: 'Bound, bail prolongé', renew: 'Renewing', rebind: 'Rebinding', dead: 'plus de bail' }[ph], ph === 'dead' ? 'ko' : 'ok'], ['Il écrit à', { bound: 'personne', new: 'son serveur', renew: 'son serveur, seul', rebind: 'tout le réseau', dead: 'tout le réseau' }[ph]], ['L\'utilisateur travaille', ph === 'dead' ? 'non' : 'oui', ph === 'dead' ? 'ko' : 'ok']]);
    if (ph === 'new') got[0] = true; if (ph === 'rebind') got[1] = true; if (ph === 'dead') got[2] = true; tickOff(el, got);
    fb(el, ph !== 'dead', { bound: 'Rien ne circule. Le client a son bail et ne demande rien : couper le serveur maintenant ne se verrait pas.', new: 'À la moitié, il écrit <b>directement</b> à son serveur, qui prolonge. Le compteur repart de zéro : un bail bien servi n\'arrive jamais à sa fin.', renew: 'Il insiste auprès de <b>son</b> serveur, sans succès. L\'utilisateur ne remarque rien.', rebind: 'Son serveur ne répond plus : il <b>diffuse</b>. N\'importe quel serveur, ou un relais, peut encore le sauver.', dead: `Terminé. Il rend l\'adresse et recommence à zéro. La panne avait commencé <b>${T(L * p / 100)}</b> plus tôt au plus tard.` }[ph]); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  $(el, 'input').addEventListener('input', e => { p = +e.target.value; draw(); }); el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dhgi : le serveur choisit. Une adresse, plusieurs pools : lequel ?
// opts.rounds = [{ from: 'interface' | 'giaddr', ip, v?, cfg: 'pools IOS', w }] ; la réponse vient du simulateur
W.dhgi = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = E.createLab(labOf('enadhcp-5')); conf(L, 'rt-siege01', 'no ip dhcp pool BILLETTERIE\nno ip dhcp pool CLUBS\n' + r.cfg); const d = L.D['rt-siege01'], N = Object.keys(d.dh.pools), hit = X.poolFor(d, r.v || '', X.ip2n(r.ip)), A = hit ? N.indexOf(hit[0]) : N.length;
  b.classList.add('dh'); b.innerHTML = `<div class="dh-pkt"><b>${r.from === 'giaddr' ? 'Demande relayée' : 'Demande reçue sur une interface du serveur'}</b><code>${r.from === 'giaddr' ? 'giaddr' : 'adresse de l\'interface'} = ${r.ip}${r.v ? `, VRF ${r.v}` : ''}</code></div><pre class="cfgx" style="margin-top:12px">${esc(r.cfg)}</pre><p class="dh-q">Quel pool répond ?</p><div class="dh-row">${[...N, 'Aucun'].map((n, i) => `<button type="button" class="chip" data-i="${i}">${n}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.e) return; b.dataset.e = 1; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === A) x.classList.add('right'); else if (x === t) x.classList.add('dh-bad'); }); done(+t.dataset.i === A, r.w); });
}, solve, o.intro || 'Le nom d\'un pool ne compte pas. Compare l\'adresse au réseau de chaque pool, masque compris.');

// ------------------------------------------------------------ dhway : où la demande s'est-elle arrêtée ? Deux debugs, un trajet
const WAY = [['Arrivée au relais', 'le relais ne voit rien, ou refuse le paquet'], ['Relais vers serveur', 'mauvaise adresse, ou pas de route aller'], ['Choix du pool', 'aucun pool ne correspond, ou plus d\'adresse'], ['Retour vers le relais', 'l\'offre part, mais n\'arrive pas'], ['Tout va bien', 'le client a son bail']];
const whereOf = r => r.ok ? 4 : ['acl', 'svc', 'o82', 'noif', 'seg'].includes(r.why) ? 0 : ['nopool', 'empty'].includes(r.why) ? 2 : r.why === 'back' ? 3 : 1;
// opts = { lab, solved?, rounds: [{ h: poste, prep: [[routeur, commandes]], ev?, w }] } ; la réponse vient du simulateur
W.dhway = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = o.solved === false ? E.createLab(labOf(o.lab)) : solved(labOf(o.lab)); for (const [d, t] of r.prep || []) conf(L, d, t); clean(L); const c = X.cliHost(L.D[r.h]), R = ['rt-stade01', 'rt-siege01']; X.release4(L, c); for (const d of R) { E.session(L, d); L.D[d].dbg = { pk: true }; L.R[d].out.length = 0; }
  const res = X.dora4(L, c), A = whereOf(res), txt = d => L.R[d].out.map(l => l.replace(/^\w+ +\d+ [\d:.]+: /, '')).join('\n') || '(rien)', out = R.map(d => `<div class="dh-log"><b>${d}</b>${esc(txt(d)).replace(/\n/g, '<br>')}</div>`).join('');
  b.classList.add('dh'); b.innerHTML = `<p class="pickq"><b>${r.h}</b> demande une adresse. Voici <code>debug ip dhcp server packet</code> sur les deux routeurs. Où s'arrête l'échange ?</p><div class="dh-tbs">${out}</div><ol class="dh-way">${WAY.map(([t, s], i) => `<li><button type="button" data-w="${i}"><b>${t}</b>${s}</button></li>`).join('')}</ol>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-w]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.w; b.querySelectorAll('[data-w]').forEach(x => { x.disabled = true; if (+x.dataset.w === A) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(i === A, r.w); });
}, solve, o.intro || 'Lis d\'abord le relais, puis le serveur. Le dernier message utile donne l\'étape.');

// ------------------------------------------------------------ dh43 : fabriquer l'option 43 d'une borne Wi-Fi, octet par octet
W.dh43 = (el, o = {}, solve = () => {}) => {
  const G1 = [['10.10.20.5'], ['10.10.20.5', '10.10.20.6']]; let won = false; const got = [false, false, false];
  el.innerHTML = `<div class="game dh">${goals(['Écris l\'option 43 pour <b>un</b> contrôleur : 10.10.20.5.', 'Ajoute un second contrôleur, <b>10.10.20.6</b>, derrière le premier. Corrige ce qui doit l\'être.', 'Casse-la : laisse deux adresses, mais annonce une longueur de <b>04</b>. Que fait la borne ?'])}<div class="dh-bench"><div class="dh-card"><label class="dh-f"><span class="dh-l">option 43 hex …</span><input type="text" value="f1" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Valeur hexadécimale de l'option 43"></label><p class="dh-cap">Les points sont facultatifs. 10 s'écrit <b>0a</b>, 20 s'écrit <b>14</b>.</p></div><div><ul class="dh-hex"></ul><div class="dh-res" style="margin-top:14px"></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const h = $(el, 'input').value.replace(/[.:\s]/g, '').toLowerCase(), okx = /^([0-9a-f]{2})*$/.test(h), by = h.match(/.{1,2}/g) || [], n = parseInt(by[1], 16), D = okx ? X.opt43({ t: 'hex', v: h }).map(X.n2ip) : [], rest = by.length - 2;
    $(el, '.dh-hex').innerHTML = by.map((x, i) => `<li class="${i === 0 ? 't' : i === 1 ? 'l' : i < 6 ? '' : 's'}">${esc(x)}<small>${i === 0 ? 'type' : i === 1 ? 'longueur' : /^[0-9a-f]{2}$/.test(x) ? parseInt(x, 16) : '?'}</small></li>`).join('');
    $(el, '.dh-res').innerHTML = dl([['Longueur annoncée', Number.isFinite(n) ? n + ' octets' : '—'], ['Octets d\'adresse écrits', Math.max(0, rest)], ['Contrôleurs compris par la borne', D.join(', ') || 'aucun', D.length ? 'ok' : 'ko']]);
    if (D.join() === G1[0].join()) got[0] = true; if (D.join() === G1[1].join()) got[1] = true; if (got[1] && okx && by[0] === 'f1' && n === 4 && rest === 8) got[2] = true; tickOff(el, got);
    fb(el, !!D.length, !okx ? 'Des paires de chiffres hexadécimaux, rien d\'autre.' : D.length ? `La borne va appeler <b>${D.join('</b> puis <b>')}</b>.` : by[0] !== 'f1' ? 'Le premier octet dit de quoi il s\'agit. Pour une liste de contrôleurs, c\'est <b>f1</b>.' : rest <= 0 ? 'Vient ensuite la longueur : <b>4 octets par adresse</b>.' : n !== rest ? `Tu annonces ${Number.isFinite(n) ? n : 0} octets et tu en écris ${rest}. La borne reçoit une valeur incohérente : elle ne trouve pas ses contrôleurs. IOS, lui, n'a rien dit.` : 'Compte quatre octets par adresse.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  $(el, 'input').addEventListener('input', draw); draw();
};

// ------------------------------------------------------------ dhvrf : le banc du relais entre VRF. Trois réglages, un seul montage qui marche
W.dhvrf = (el, o = {}, solve = () => {}) => {
  const st = { h: 'plain', v: '0', p: '1' }; let won = false; const got = [false, false, false], lab = labOf('enadhcp-5');
  el.innerHTML = `<div class="game dh">${goals(['Garde le helper ordinaire : à quelle étape la demande meurt-elle ?', 'Ajoute seulement le mot <b>global</b>. Le serveur reçoit la demande… que répond-il ?', 'Trouve la combinaison qui donne un bail à <b>tab-club01</b>.'])}<div class="dh-bench"><div class="dh-card">${seg('h', 'Relais · ip helper-address', [['plain', '10.255.0.1'], ['glob', 'global 10.255.0.1']])}${seg('v', 'Relais · information option vpn', [['0', 'absente'], ['1', 'présente']])}${seg('p', 'Serveur · pool CLUBS', [['1', 'vrf PARTENAIRES'], ['0', 'sans vrf']])}</div><div><div class="dh-log dh-a"></div><div class="dh-log dh-b" style="margin-top:10px"></div></div></div><div class="dh-res" style="margin-top:4px"></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const L = E.createLab(lab); conf(L, 'rt-siege01', `ip dhcp excluded-address vrf PARTENAIRES 10.40.60.1 10.40.60.20${st.p === '0' ? '\nip dhcp pool CLUBS\nno vrf PARTENAIRES' : ''}`); conf(L, 'rt-stade01', `${st.v === '1' ? '' : 'no '}ip dhcp relay information option vpn\ninterface gi0/0/1.60\nno ip helper-address 10.255.0.1\nip helper-address ${st.h === 'glob' ? 'global ' : ''}10.255.0.1`); clean(L);
    const c = X.cliHost(L.D['tab-club01']); X.release4(L, c); for (const d of ['rt-stade01', 'rt-siege01']) { L.D[d].dbg = { pk: true }; L.R[d].out.length = 0; } const r = X.dora4(L, c), T = d => `<b>${d}</b>` + esc(L.R[d].out.slice(0, 6).map(l => l.replace(/^\w+ +\d+ [\d:.]+: /, '')).join('\n') || '(rien)').replace(/\n/g, '<br>'); press(el, st); $(el, '.dh-a').innerHTML = T('rt-stade01'); $(el, '.dh-b').innerHTML = T('rt-siege01');
    $(el, '.dh-res').innerHTML = dl([['tab-club01', r.ok ? X.n2ip(r.lease.ip) : 'aucune adresse', r.ok ? 'ok' : 'ko']]); if (st.h === 'plain') got[0] = true; if (st.h === 'glob' && st.v === '0' && st.p === '1') got[1] = true; if (r.ok) got[2] = true; tickOff(el, got);
    fb(el, r.ok, r.ok ? 'Le relais cherche le serveur dans la table globale, dit d\'où vient la demande, et le serveur pioche dans le pool de cette VRF. <b>Trois réglages, un seul montage.</b>' : st.h === 'plain' ? 'Le helper est cherché dans la table de la <b>VRF</b> de l\'interface. PARTENAIRES n\'a pas de route vers 10.255.0.1 : rien n\'arrive au siège.' : r.why === 'nopool' ? st.v === '0' ? 'La demande arrive, mais sans étiquette. Le serveur cherche un pool <b>global</b> pour 10.40.60.1, et le pool CLUBS est rangé dans la VRF.' : 'Le relais annonce la VRF PARTENAIRES, mais le pool n\'y est plus rattaché.' : 'Le serveur répond, mais vers 10.40.60.1 : une adresse que la table globale ne connaît pas. L\'offre se perd.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dhflag : M, O, A. Trois bits, et ce que fait le poste
W.dhflag = (el, o = {}, solve = () => {}) => {
  const st = { M: '0', O: '0', A: '1' }; let won = false; const got = [false, false, false], lab = labOf('enadhcp-6');
  el.innerHTML = `<div class="game dh">${goals(['Une seule adresse, <b>calculée par le poste</b>, et le DNS fourni par DHCPv6.', 'Une seule adresse, <b>donnée par le serveur</b>.', 'Provoque le défaut que l\'audit déteste : <b>deux</b> adresses globales, dont une inconnue du serveur.'])}<div class="dh-bench"><div class="dh-card">${seg('M', 'M · managed-config-flag', [['0', '0'], ['1', '1']])}${seg('O', 'O · other-config-flag', [['0', '0'], ['1', '1']])}${seg('A', 'A · autoconfiguration du préfixe', [['1', '1 (défaut)'], ['0', '0 : no-autoconfig']])}</div><div><pre class="dh-log dh-if"></pre><div class="dh-res" style="margin-top:12px"></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const L = E.createLab(lab), f = (k, c) => `${st[k] === '1' ? '' : 'no '}${c}`; conf(L, 'rt-stade01', `interface gi0/0/1.45\n${f('M', 'ipv6 nd managed-config-flag')}\n${f('O', 'ipv6 nd other-config-flag')}\n${st.A === '0' ? '' : 'no '}ipv6 nd prefix 2001:db8:a0:45::/64 no-autoconfig`); press(el, st); const S = E.session(L, 'rt-stade01'), A = E.api.addrs6(L, 'vip01'), l = L.D.vip01.l6, how = A.map(a => a.how).sort().join();
    $(el, '.dh-if').textContent = 'show ipv6 interface gi0/0/1.45 | include Hosts\n' + E.exec(S, 'show ipv6 interface gi0/0/1.45 | include Hosts').out; $(el, '.dh-res').innerHTML = dl([['Adresse par SLAAC', A.some(a => a.how === 'slaac') ? 'oui' : 'non'], ['Adresse par DHCPv6', A.some(a => a.how === 'dhcp') ? 'oui' : 'non'], ['DNS par DHCPv6', l && l.dns.length ? 'oui' : 'non']]);
    if (how === 'slaac' && l && l.dns.length) got[0] = true; if (how === 'dhcp') got[1] = true; if (how === 'dhcp,slaac') got[2] = true; tickOff(el, got);
    fb(el, true, how === 'dhcp,slaac' ? 'M <b>ajoute</b> une adresse, il n\'en retire pas. Le préfixe portait encore A = 1 : le poste s\'en est fabriqué une deuxième.' : how === 'dhcp' ? 'M = 1 et A = 0 : le bail est la seule source d\'adresse. C\'est ce que veut un audit.' : how === 'slaac' ? l ? 'Le poste calcule son adresse, puis demande le reste : c\'est le DHCPv6 <b>sans état</b>.' : 'SLAAC seul : une adresse, mais personne ne lui parle de DNS.' : st.O === '1' ? 'Il demande des options… sans avoir d\'adresse globale.' : 'Ni M ni A : le poste n\'a que son adresse de lien.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dhpfx : découper un préfixe délégué
W.dhpfx = (el, o = {}, solve = () => {}) => {
  const st = { l: 56 }; let won = false, sub = '::1:0:0:0:1'; const got = [false, false, false], P = X.p6('2001:db8:c0de:4500::');
  el.innerHTML = `<div class="game dh">${goals(['Avec un <b>/56</b>, écris le suffixe qui donne <b>2001:db8:c0de:4510::1</b>.', 'Toujours en /56, écris <b>::110:0:0:0:1</b>. Le 1 de tête disparaît : pourquoi ?', 'L\'opérateur ne délègue plus qu\'un <b>/64</b>. Combien de réseaux peux-tu encore faire ?'])}<div class="dh-bench"><div class="dh-card">${seg('l', 'Préfixe délégué', [[48, '/48'], [56, '/56'], [60, '/60'], [64, '/64']])}<label class="dh-f"><span class="dh-l">ipv6 address AURORA-PD … /64</span><input type="text" value="${sub}" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Suffixe"></label></div><div class="dh-res"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    press(el, st); const h = X.p6($(el, 'input').value.trim()), p = X.net6(P, st.l), a = h && X.join6(p, st.l, h), n = 2 ** (64 - st.l); $(el, '.dh-res').innerHTML = dl([['Préfixe reçu', `${X.f6(p, true)}/${st.l}`], ['Bits libres pour tes réseaux', 64 - st.l], ['Réseaux /64 possibles', n], ['Adresse de l\'interface', a ? X.f6(a, true) : 'suffixe illisible', a ? 'ok' : 'ko']]);
    if (st.l === 56 && a === X.p6('2001:db8:c0de:4510::1')) got[0] = true; if (st.l === 56 && h === X.p6('::110:0:0:0:1')) got[1] = true; if (st.l === 64) got[2] = true; tickOff(el, got);
    fb(el, !!a, !a ? 'Quatre groupes pour la machine, un pour le réseau : <code>::10:0:0:0:1</code>.' : st.l === 64 ? 'Aucun bit libre : <b>un seul</b> réseau. Caisses et postes devraient le partager. Il faut demander un préfixe plus court à l\'opérateur.' : h === X.p6('::110:0:0:0:1') && st.l === 56 ? 'Les 56 premiers bits viennent de l\'opérateur. Ce que ton suffixe écrit à leur place est <b>ignoré</b> : de 0110, il ne reste que 10.' : `Les ${st.l} premiers bits viennent de l'opérateur, les autres de ton suffixe.`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  $(el, 'input').addEventListener('input', draw); el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st.l = +b.dataset.v; draw(); }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENARSI « DMVPN : mGRE, NHRP et IPsec » : mini-jeux propres au cours.
   Les verdicts sont recalculés par le modèle du simulateur (G.DMV) : cache NHRP, routes, chemins, états. Les réponses se
   comparent par index ou identifiant, jamais par libellé affiché (la typographie de l'application change les espaces). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.DMV, E = NS.ENGINE, LABS = NS.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); return S; };
const conf = (L, r, text) => play(L, r, 'configure terminal\n' + text);
const solved = lab => { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); return L; };
const fresh = L => { L.st.cnt = {}; for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; for (const a of Object.values(r.acl)) a.e.forEach(x => { x.hits = 0; }); } return L; };
// Oublie les tunnels directs déjà appris, comme si personne ne s'était parlé
const cold = L => { for (const c of Object.values(L.st.nh)) for (const [k, e] of Object.entries(c)) if (!e.reg) delete c[k]; L.st.pend = {}; NS.compute(L); return L; };
const goals = G_ => `<ol class="dm-tasks">${G_.map((t, i) => `<li data-t="${i}"><span class="dm-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
const seg = (id, lab, opts) => `<div class="dm-f"><span class="dm-l" id="dm-${id}">${lab}</span><div class="dm-seg" role="group" aria-labelledby="dm-${id}">${opts.map(([v, t]) => `<button type="button" class="btn ghost sm" data-f="${id}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`;
const press = (el, st) => el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
const tickOff = (el, got) => got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));

// ------------------------------------------------------------ dmterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? }
W.dmterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false);
  for (const [r, t] of o.prep || []) play(L, r, t);
  L.st.cnt = {}; for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; for (const a of Object.values(r.acl)) a.e.forEach(x => { x.hits = 0; }); }
  let won = false; const T = {};
  el.innerHTML = `<div class="game dm dm-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="dm-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="dm-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api, ran); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show int\w*/, 'show interfaces').replace(/^show run\S*/, 'show run').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); check(); };
  const mount = $(el, '.dm-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="dm-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ dmspot : trouver dans une sortie réelle la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.dmspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('dm');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="dm-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="dm-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(A.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');
// ------------------------------------------------------------ dmcount : combien de tunnels pour n sites ?
W.dmcount = (el, o = {}, solve = () => {}) => {
  const st = { m: 'full' }; let n = 8, won = false; const got = [false, false, false];
  el.innerHTML = `<div class="game dm dm-countg">${goals(['En tunnels classiques, règle le curseur sur <b>4 sites</b> et lis combien de tunnels il faut pour que chacun parle à chacun.', 'Trouve le nombre de sites à partir duquel on dépasse <b>100 tunnels</b>.', 'Passe en DMVPN et pousse le curseur à <b>50 sites</b> : regarde ce qui ne bouge pas.'])}${seg('m', 'Technique', [['full', 'Tunnels point à point'], ['dm', 'DMVPN']])}<label class="dm-f"><span class="dm-l">Nombre de sites, siège compris : <b class="dm-n"></b></span><input type="range" min="3" max="50" value="8" aria-label="Nombre de sites"></label><div class="dm-bench"><svg viewBox="0 0 300 220" class="dm-svg" role="img" aria-label="Liaisons à configurer"></svg><dl class="dm-dl"></dl></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    press(el, st); $(el, '.dm-n').textContent = n; const full = st.m === 'full', t = n * (n - 1) / 2, P = Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [150 + 95 * Math.cos(a), 110 + 95 * Math.sin(a)]; }); let s = '';
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (full || i === 0) s += `<line x1="${P[i][0]}" y1="${P[i][1]}" x2="${P[j][0]}" y2="${P[j][1]}" class="${full ? 'w' : 'good'}" style="stroke-width:${n > 20 ? .5 : 1.4}"/>`; $(el, 'svg').innerHTML = s + P.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i ? n > 25 ? 3.5 : 6 : 9}" class="${i ? 'nd' : 'hb'}"/>`).join('');
    $(el, '.dm-dl').innerHTML = [['Tunnels à configurer', full ? t : `${n} interfaces, une par routeur`], ['Interfaces Tunnel sur le siège', full ? n - 1 : 1], ['Lignes à toucher sur le siège pour un site de plus', full ? 'un tunnel de plus' : 0], ['Réseaux IP à réserver', full ? `${t} réseaux /30` : '1 réseau /24']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    if (full && n === 4) got[0] = true; if (full && n === 15) got[1] = true; if (!full && n === 50) got[2] = true; tickOff(el, got);
    fb(el, true, full ? n === 4 ? '4 sites : 4 × 3 ÷ 2 = <b>6 tunnels</b>. Encore jouable.' : n === 15 ? '15 sites : <b>105 tunnels</b>, 210 interfaces à écrire. Le seuil est franchi.' : `${n} sites : ${n} × ${n - 1} ÷ 2 = <b>${t}</b> tunnels.` : `Les traits verts sont les enregistrements. Les tunnels entre sites naîtront <b>au besoin</b>, sans configuration. Le siège garde <b>une</b> interface.`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  $(el, 'input').addEventListener('input', e => { n = +e.target.value; draw(); }); el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st.m = b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dmfact : le facteur. Prochain saut, puis adresse à écrire sur l'enveloppe
// opts = { lab, prep?, rounds: [{ r, dst, warm?: [[routeur, destination]], w }] }
W.dmfact = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = cold(solved(labOf(o.lab))); for (const [x, t] of [...(o.prep || []), ...(r.prep || [])]) conf(L, x, t); cold(L); for (const [x, d] of r.warm || []) play(L, x, `ping ${d} source gi0/0/1`);
  const R = L.R[r.r], g = NS.nextHop(L, r.r, '', NS.ip2n(r.dst)), i = R.ifs.Tu0, e = NS.nhFind(L, r.r, i, g.gw), pub = ['SIEGE', 'STADE', 'BOUTIQUE', 'ENTREPOT'].filter(n => n !== r.r && L.R[n]).map(n => L.R[n].ifs['Gi0/0/0'].ip), a1 = e ? pub.indexOf(e.nbma) : pub.length;
  const hops = ['SIEGE', 'STADE', 'BOUTIQUE', 'ENTREPOT'].filter(n => n !== r.r && L.R[n]).map(n => L.R[n].ifs.Tu0.ip), a0 = hops.indexOf(g.gw), S = E.session(L, r.r); S.mode = 'priv'; let k = 0, ok = true;
  const rt = NS.ribOf(L, r.r, '').filter(x => /^[DOBHS]/.test(x.code)).map(x => `${NS.pad(x.code + (x.ovr ? ' %' : ''), 5)}${NS.pad(NS.pk(x.p, x.m), 16)} ${x.nh != null ? 'via ' + NS.n2ip(x.ovr ? x.ovr.nh : x.nh) : 'connecté'}, ${x.ifn}`).join('\n');
  b.classList.add('dm'); b.innerHTML = `<div class="dm-pkt"><b>${r.r} doit envoyer un paquet</b><code>vers ${r.dst}</code></div><div class="dm-tbs"><div class="dm-tb"><b>Table de routage (extrait)</b><pre>${esc(rt)}</pre></div><div class="dm-tb"><b>show ip nhrp</b><pre>${esc((E.exec(S, 'show ip nhrp').out || '(vide)').split('\n').filter(l => /via|NBMA|vide/.test(l)).join('\n'))}</pre></div></div><p class="dm-q">Prochain saut choisi par la table de routage ?</p><div class="dm-row">${hops.map((h, j) => `<button type="button" class="chip" data-q="0" data-i="${j}">${NS.n2ip(h)}</button>`).join('')}</div><p class="dm-q">Quelle adresse <b>publique</b> écrit-il sur l'enveloppe ?</p><div class="dm-row">${[...pub.map(NS.n2ip), 'Inconnue : il demande au NHS'].map((h, j) => `<button type="button" class="chip" data-q="1" data-i="${j}" disabled>${h}</button>`).join('')}</div>`;
  b.addEventListener('click', ev => { const t = ev.target.closest('[data-q]'); if (!t || +t.dataset.q !== k) return; const A = [a0, a1][k], y = +t.dataset.i === A; ok = ok && y; b.querySelectorAll(`[data-q="${k}"]`).forEach(x => { x.disabled = true; if (+x.dataset.i === A) x.classList.add('right'); else if (x === t) x.classList.add('dm-bad'); }); k++; if (k === 1) b.querySelectorAll('[data-q="1"]').forEach(x => { x.disabled = false; }); else done(ok, r.w); });
}, solve, o.intro || 'La route donne un prochain saut ; NHRP donne l\'adresse publique de ce prochain saut.');

// ------------------------------------------------------------ dmpath : premier paquet, puis les suivants. Par où passent-ils ?
// opts.rounds = [{ p, lab, solved?, prep: [[routeur, commandes]], a: hôte, b: hôte, w }]
W.dmpath = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const lab = labOf(r.lab), L = cold(r.solved === false ? E.createLab(lab) : solved(lab)); for (const [x, t] of r.prep || []) conf(L, x, t); cold(L); const v = p => !p ? 2 : /SIEGE/.test(p) ? 0 : 1, A = [v(NS.api.path(L, r.a, r.b)), v(NS.api.direct(L, r.a, r.b))], T = ['par SIEGE', 'tout droit', 'nulle part']; let k = 0, ok = true;
  b.classList.add('dm'); b.innerHTML = `<p class="pickq">${r.p}</p>${(r.prep || []).length ? `<pre class="cfgx">${esc(r.prep.map(([x, t]) => t.split('\n').map(l => `${x}(config)# ${l.trim()}`).join('\n')).join('\n'))}</pre>` : ''}${['Le <b>premier</b> paquet passe…', 'Quelques secondes plus tard, les suivants passent…'].map((q, j) => `<p class="dm-q">${q}</p><div class="dm-row">${T.map((x, i) => `<button type="button" class="chip" data-q="${j}" data-i="${i}" ${j ? 'disabled' : ''}>${x}</button>`).join('')}</div>`).join('')}`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-q]'); if (!t || +t.dataset.q !== k) return; const y = +t.dataset.i === A[k]; ok = ok && y; b.querySelectorAll(`[data-q="${k}"]`).forEach(x => { x.disabled = true; if (+x.dataset.i === A[k]) x.classList.add('right'); else if (x === t) x.classList.add('dm-bad'); }); k++; if (k === 1) b.querySelectorAll('[data-q="1"]').forEach(x => { x.disabled = false; }); else done(ok, r.w); });
}, solve, o.intro || 'Deux questions par manche : le premier paquet, puis les suivants.');

// ------------------------------------------------------------ dmbench : le banc du hub. Trois réglages EIGRP, deux réglages NHRP, et ce que voit STADE
// opts.mode = 'p2' (split horizon, next-hop-self) ou 'p3' (résumé, redirect, shortcut en plus)
W.dmbench = (el, o = {}, solve = () => {}) => {
  const p3 = o.mode === 'p3', st = p3 ? { sh: '0', nh: '0', sum: '0', red: '0', sc: '1' } : { sh: '1', nh: '1', sum: '0', red: '0', sc: '0' }; let won = false; const got = [false, false, false], base = labOf('enadmvpn-4');
  const GOALS = p3 ? ['Réduis la table de STADE à <b>une seule</b> route EIGRP, et constate que le détour par SIEGE devient permanent.', 'Ajoute le réglage de SIEGE qui fait naître le raccourci : <b>une</b> route EIGRP, et un chemin direct.', 'Interdis le raccourci sur STADE et vérifie que la redirection de SIEGE, seule, ne suffit pas.'] : ['Observe le réglage d\'origine : STADE ignore le LAN de BOUTIQUE. Puis fais-le <b>apparaître</b> dans sa table.', 'Avec ce seul changement, regarde le chemin : tout passe encore par SIEGE. Trouve le second réglage qui le rend <b>direct</b>.', 'Remets le <i>split horizon</i> en laissant le reste : que devient la route ?'];
  el.innerHTML = `<div class="game dm dm-hubg">${goals(GOALS)}<div class="dm-bench"><div>${seg('sh', 'SIEGE · split horizon sur Tunnel0', [['1', 'actif'], ['0', 'désactivé']])}${seg('nh', 'SIEGE · next-hop-self', [['1', 'actif'], ['0', 'désactivé']])}${p3 ? seg('sum', 'SIEGE · résumé 10.0.0.0/8', [['0', 'non'], ['1', 'oui']]) + seg('red', 'SIEGE · ip nhrp redirect', [['0', 'non'], ['1', 'oui']]) + seg('sc', 'STADE · ip nhrp shortcut', [['1', 'oui'], ['0', 'non']]) : ''}</div><div><div class="dm-tb"><b>STADE : routes apprises</b><pre class="dm-rt" aria-live="polite"></pre></div><div class="dm-tb"><b>CAISSE-2 vers CAISSE-3, une fois lancé</b><p class="dm-way"></p></div></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const L = E.createLab(base); conf(L, 'SIEGE', `interface tunnel 0\n${st.red === '1' ? '' : 'no '}ip nhrp redirect\nrouter eigrp AURORA\naddress-family ipv4 unicast autonomous-system 100\naf-interface tunnel 0\n${st.sh === '1' ? '' : 'no '}split-horizon\n${st.nh === '1' ? '' : 'no '}next-hop-self${st.sum === '1' ? '\nsummary-address 10.0.0.0 255.0.0.0' : ''}`); for (const r of ['STADE', 'BOUTIQUE', 'ENTREPOT']) conf(L, r, `interface tunnel 0\n${st.sc === '1' ? '' : 'no '}ip nhrp shortcut`); play(L, 'STADE', 'ping 10.3.0.10 source gi0/0/1');
    const T = NS.ribOf(L, 'STADE', '').filter(e => /^[DH]/.test(e.code)), D = T.filter(e => e.code === 'D'), has = D.some(e => NS.pk(e.p, e.m) === '10.3.0.0/24'), way = NS.api.direct(L, 'CAISSE-2', 'CAISSE-3'), dir = way === 'STADE,BOUTIQUE';
    press(el, st); $(el, '.dm-rt').textContent = T.map(e => `${NS.pad(e.code + (e.ovr ? ' %' : ''), 5)}${NS.pad(NS.pk(e.p, e.m), 16)} via ${e.nh != null ? NS.n2ip(e.nh) : 'Tunnel0 (connecté)'}`).join('\n') || '(aucune)'; $(el, '.dm-way').innerHTML = way ? way.split(',').map(x => `<b class="${x === 'SIEGE' ? 'mid' : ''}">${x}</b>`).join(' <span aria-hidden="true">→</span> ') : '<b class="no">pas de route</b>';
    if (p3) { if (D.length === 1 && !dir && way) got[0] = true; if (D.length === 1 && dir) got[1] = true; if (st.red === '1' && st.sc === '0' && !dir && way) got[2] = true; } else { if (has) got[0] = true; if (has && dir) got[1] = true; if (got[0] && st.sh === '1' && !has) got[2] = true; } tickOff(el, got);
    fb(el, true, !way ? 'SIEGE a appris 10.3.0.0/24 par Tunnel0 : le split horizon lui interdit de le renvoyer par Tunnel0. STADE n\'en sait rien.' : dir ? st.sum === '1' ? 'La table de STADE tient en <b>une route</b> EIGRP. Les routes <b>H</b> sont nées du trafic, et disparaîtront avec lui.' : p3 && st.nh === '1' ? 'STADE pointe vers SIEGE, mais NHRP a remplacé le prochain saut (le signe <b>%</b>). Direct, avec une grosse table.' : 'Le prochain saut est BOUTIQUE elle-même : STADE demande son adresse publique au NHS et monte un tunnel direct. C\'est la <b>phase 2</b>.' : st.red === '1' ? 'SIEGE prévient STADE qu\'un meilleur chemin existe, mais STADE n\'a pas le droit de l\'installer.' : 'Le prochain saut est SIEGE : tout le trafic fait le détour. Rien ne pousse STADE à chercher mieux.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dmstate : l'échelle des états. Casse un étage, lis show dmvpn
W.dmstate = (el, o = {}, solve = () => {}) => {
  const st = { net: '1', psk: '1', esp: '1', key: '1', au: '1' }; let won = false; const seen = new Set(), L = solved(labOf('enadmvpn-5'));
  const F = [['net', 'Interface Tunnel0', [['1', 'active'], ['0', 'shutdown']]], ['psk', 'Clé pré-partagée', [['1', 'Nuage-2027'], ['0', 'nuage-2027']]], ['esp', 'Pare-feu de l\'opérateur', [['1', 'laisse tout'], ['0', 'bloque ESP']]], ['key', 'tunnel key', [['1', '100'], ['0', '110']]], ['au', 'ip nhrp authentication', [['1', 'AURORA'], ['0', 'AUR0RA']]]];
  const ST = [['INTF', 'Tunnel0 est fermé', 'L\'interface elle-même est arrêtée. Rien d\'autre ne compte avant de l\'ouvrir.'], ['IKE', 'IPsec n\'est pas établi', 'Les deux routeurs ne se sont pas mis d\'accord. NHRP n\'a même pas commencé : il attend le chiffrement.'], ['NHRP', 'pas de réponse du NHS', 'Le tunnel est prêt, la demande d\'enregistrement part, aucune réponse. ESP filtré, clé de tunnel ou authentification : trois causes, le même mot.'], ['UP', 'enregistré', 'Le site est dans l\'annuaire. S\'il ne joint toujours rien, la panne est <b>au-dessus</b> : routes et multicast.']];
  el.innerHTML = `<div class="game dm dm-stateg">${goals(['Fais apparaître les <b>quatre</b> états au moins une fois : INTF, IKE, NHRP et UP.', 'Trouve <b>deux causes différentes</b> qui donnent le même état NHRP.'])}<div class="dm-bench"><div class="dm-card"><h5>STADE</h5>${F.map(x => seg(...x)).join('')}</div><div><ol class="dm-steps">${ST.map(([k, t]) => `<li data-s="${k}"><b>${k}</b><span>${t}</span></li>`).join('')}</ol><pre class="cfgx dm-out" aria-live="polite"></pre></div></div><div class="gfb" aria-live="polite"></div></div>`; const why = new Set(), got = [false, false];
  const draw = () => {
    conf(L, 'STADE', `interface tunnel 0\n${st.net === '1' ? 'no ' : ''}shutdown\ntunnel key ${st.key === '1' ? 100 : 110}\nip nhrp authentication ${st.au === '1' ? 'AURORA' : 'AUR0RA'}\ncrypto ikev2 keyring KR-NUAGE\npeer SITES\npre-shared-key ${st.psk === '1' ? 'Nuage-2027' : 'nuage-2027'}\nip access-list extended OP\n${st.esp === '1' ? 'no ' : ''}10 deny esp any any\n${st.esp === '1' ? '' : '20 permit ip any any'}\ninterface gi0/0/0\n${st.esp === '1' ? 'no ' : ''}ip access-group OP in`);
    const S = E.session(L, 'STADE'); S.mode = 'priv'; const a = E.exec(S, 'show dmvpn').out.split('\n'), row = a.find(l => /198\.51\.100\.2/.test(l)) || '', now_ = ['INTF', 'IKE', 'NHRP', 'UP'].find(k => new RegExp(`\\s${k}\\s`).test(row)) || 'INTF'; const n = E.exec(S, 'show ip nhrp nhs').out.split('\n')[2];
    press(el, st); seen.add(now_); if (now_ === 'NHRP') for (const k of ['esp', 'key', 'au']) if (st[k] === '0' && ['esp', 'key', 'au'].filter(z => st[z] === '0').length === 1) why.add(k); const at = ST.findIndex(x => x[0] === now_); el.querySelectorAll('[data-s]').forEach((x, i) => { x.className = i === at ? at === 3 ? 'ok' : 'ko' : i < at ? 'past' : ''; });
    $(el, '.dm-out').textContent = `STADE# show dmvpn\n # Ent  Peer NBMA Addr Peer Tunnel Add State  UpDn Tm Attrb\n${row}\nSTADE# show ip nhrp nhs\n${n}`; got[0] = seen.size === 4; got[1] = why.size > 1; tickOff(el, got); fb(el, true, ST[at][2]); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};

// ------------------------------------------------------------ dmospf : le banc des types de réseau OSPF
W.dmospf = (el, o = {}, solve = () => {}) => {
  const st = { h: 'p2p', s: 'p2p', p: '1' }, N = { p2p: 'point-to-point', bcast: 'broadcast', p2mp: 'point-to-multipoint' }; let won = false; const got = [false, false, false, false], lab = labOf('enadmvpn-7');
  const GOALS = ['Laisse le type par défaut partout, et compte les sites qui tiennent.', 'Change <b>seulement</b> SIEGE en point-to-multipoint : pourquoi n\'y a-t-il plus personne ?', 'Obtiens trois voisins stables <b>sans DR</b>, avec SIEGE comme prochain saut.', 'Obtiens trois voisins stables en <b>broadcast</b>, avec le site distant comme prochain saut.'];
  el.innerHTML = `<div class="game dm dm-ospg">${goals(GOALS)}<div class="dm-bench"><div>${seg('h', 'SIEGE · ip ospf network', Object.entries(N))}${seg('s', 'Les trois sites · ip ospf network', Object.entries(N))}${seg('p', 'Les trois sites · ip ospf priority', [['1', '1 (défaut)'], ['0', '0']])}</div><div><pre class="cfgx dm-nb" aria-live="polite"></pre><div class="dm-tb"><b>STADE : route vers le LAN de BOUTIQUE</b><pre class="dm-rt"></pre></div></div></div><div class="gfb" aria-live="polite"></div></div>`; let touched = false;
  const draw = () => {
    const L = E.createLab(lab); conf(L, 'ENTREPOT', 'interface tunnel 0\nip nhrp map multicast 198.51.100.2'); for (const r of ['SIEGE', 'STADE', 'BOUTIQUE', 'ENTREPOT']) conf(L, r, `interface tunnel 0\nip ospf network ${N[r === 'SIEGE' ? st.h : st.s]}${r === 'SIEGE' ? '' : `\nip ospf priority ${st.p}`}`); press(el, st);
    const S = E.session(L, 'SIEGE'); S.mode = 'priv'; $(el, '.dm-nb').textContent = 'SIEGE# show ip ospf neighbor\n' + ((E.exec(S, 'show ip ospf neighbor').out || '').split('\n').filter(Boolean).map(l => l.replace(/ {2}\d\d:\d\d:\d\d.*?(172\S+).*/, '  $1').replace(/Dead Time +Address +Interface/, 'Address')).join('\n') || '(aucun voisin)');
    const ok = ['STADE', 'BOUTIQUE', 'ENTREPOT'].filter(r => NS.api.os(L, 'SIEGE', r) && NS.api.os(L, r, 'SIEGE')).length, e = NS.api.rib(L, 'STADE', '10.3.0.0/24'); $(el, '.dm-rt').textContent = e ? `O    10.3.0.0/24 [110/${e.met}] via ${NS.n2ip(e.nh)}, Tunnel0` : '(absente)'; const any = L.c.adj.filter(a => a.a === 'SIEGE').length, bad = L.c.adj.filter(a => a.a === 'SIEGE' && a.st === 'FULL').length === 3 && ok < 3;
    if (st.h === 'p2p' && st.s === 'p2p') got[0] = true; if (st.h === 'p2mp' && st.s === 'p2p') got[1] = true; if (ok === 3 && st.h === 'p2mp') got[2] = true; if (ok === 3 && st.h === 'bcast') got[3] = true; tickOff(el, got);
    fb(el, true, ok === 3 ? st.h === 'bcast' ? 'SIEGE est DR, personne ne peut lui disputer la place. Le prochain saut est le site lui-même : c\'est la <b>phase 2</b>.' : 'Trois voisins, pas d\'élection, prochain saut SIEGE : le type fait pour la <b>phase 1</b> et la <b>phase 3</b>.' : !any ? 'Aucun voisin : <b>Hello 30, Dead 120</b> en point-to-multipoint, <b>10 et 40</b> dans les autres types. Les minuteries diffèrent, les Hello sont ignorés.' : bad && st.h !== st.s ? 'Des voisins FULL… et des routes inutilisables : un côté élit un DR, l\'autre non. Les bases ne décrivent pas le même réseau.' : bad ? 'Tous FULL, mais avec une priorité égale, des sites se croient <b>DR</b> : ils ne voient pas les autres sites, seulement SIEGE. Les routes manquent. Un site ne doit jamais pouvoir gagner l\'élection.' : 'Un seul voisin tient. En point-to-point, OSPF n\'en admet qu\'un par interface : chaque Hello d\'un autre site chasse le précédent.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

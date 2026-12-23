/* Uptime — cours EIGRP et OSPF avancé : mini-jeux propres au cours. Les réponses sont calculées avec le simulateur
   (métrique EIGRP, condition de faisabilité, masques), jamais comparées à un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.IGP, { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const fr = n => n.toLocaleString('fr-FR').replace(/ /g, ' ');
// verrouille une manche et rend le verdict
const lockAnd = (b, ok, why, done) => { b.dataset.lock = 1; $$(b, 'button,input').forEach(x => { x.disabled = true; }); done(ok, why); };

// ================================================================ 1. igTerm : un vrai terminal de mission, dans la leçon
// opts = { lab, on, solved?: true (solution de la mission déjà appliquée), pre?: [[routeur, commandes]], steps: [{ t, c(L, api, dernier) }], win? } ; dernier = { line, out }
W.igTerm = (el, o = {}, solve = () => {}) => {
  const spec = X.LABS.find(l => l.id === o.lab), L = X.createLab(spec), E = X.engine; let k = 0, last = { line: '', out: '' }, over = false;
  const sol = o.solved ? (spec.solOrder || Object.keys(spec.solution)).map(r => [r, spec.solution[r]]) : [];
  for (const [r, txt] of sol.concat(o.pre || [])) { const S = E.session(L, r); txt.split('\n').forEach(l => E.exec(S, l)); }
  for (const r of Object.values(L.R)) r.out.length = 0; L.ev.length = 0;
  el.innerHTML = `<div class="game ig-g ig-term"><ol class="ig-steps">${o.steps.map((s, i) => `<li data-i="${i}">${s.t}</li>`).join('')}</ol><div class="ig-mount"></div><div class="gfb"></div></div>`;
  const paint = () => $$(el, '.ig-steps li').forEach((li, i) => { li.classList.toggle('y', i < k); li.classList.toggle('now', i === k); if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  const check = () => {
    if (over) return; let moved = false;
    while (k < o.steps.length) { let v = false; try { v = !!o.steps[k].c(L, X.api, last); } catch (e) { v = false; } if (!v) break; k++; moved = true; last = { line: '', out: '' }; }
    if (!moved) return; paint();
    if (k === o.steps.length) { over = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } else fb(el, true, `Étape ${k} validée. Suivante : ${o.steps[k].t}`);
  };
  const mount = $(el, '.ig-mount'), T = G.Uptime && G.Uptime.term;
  if (T && T.create) {
    const t = T.create({ E, L, name: o.on, banner: `${o.on} : même simulateur que les missions. Tape « enable » pour commencer.`, onCommand: (line, res) => { last = { line: String(line).trim(), out: (res && res.out) || '' }; check(); }, onActivity: () => {} });
    mount.appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else { // repli hors de l'application
    const S = E.session(L, o.on); mount.innerHTML = '<pre></pre><input aria-label="Commande">'; const inp = $(mount, 'input');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = E.exec(S, inp.value); last = { line: inp.value.trim(), out: r.out || '' }; $(mount, 'pre').textContent += E.prompt(S) + inp.value + '\n' + last.out + '\n'; inp.value = ''; check(); });
  }
  paint(); fb(el, true, 'Les étapes se cochent toutes seules. « ? » et Tab fonctionnent comme sur un vrai routeur.');
};

// ================================================================ 2. igMetric : composer la métrique d'un chemin
const K0 = [1, 0, 1, 0, 0];
W.igMetric = (el, o = {}, solve = () => {}) => rounds(el, [
  { to: '10.4.30.0/24', hops: [['ce-nord', null, ['Gi0/0/0', 1000000, 10]], ['ce-sud', ['Gi0/0/0', 1000000, 10], ['Gi0/0/1', 1000000, 10]], ['ce-gym', ['Gi0/0/0', 1000000, 10], ['Gi0/0/2 (LAN)', 1000000, 10]]], w: 'Trois interfaces de sortie, celle du LAN comprise. À débit égal partout, chaque saut Gigabit ajoute 10 µs, soit 256 points.' },
  { to: '10.4.30.0/24', hops: [['ce-nord', null, ['Gi0/0/1', 200000, 10]], ['ce-pont', ['Gi0/0/0', 200000, 10], ['Gi0/0/1', 1000000, 10]], ['ce-gym', ['Gi0/0/1', 1000000, 10], ['Gi0/0/2 (LAN)', 1000000, 10]]], w: 'La radio à 200 Mb/s fixe le débit de tout le chemin : 10⁷ ÷ 200 000 = 50. Les deux autres interfaces, plus rapides, n\'y changent rien.' },
  { to: '10.255.4.3/32', hops: [['ce-nord', null, ['Gi0/0/0', 1000000, 10]], ['ce-sud', ['Gi0/0/0', 1000000, 10], ['Gi0/0/1', 1000000, 10]], ['ce-gym', ['Gi0/0/0', 1000000, 10], ['Loopback0', 8000000, 5000]]], w: 'Une loopback déclare 8 Gb/s et 5 000 µs de délai : elle ne limite pas le débit, mais son délai écrase tout le reste. D\'où ces métriques autour de 130 000 dans tes tables.' },
  { to: '10.4.20.0/24', hops: [['ce-gym', null, ['Fa0/1/0', 100000, 100]], ['ce-nord', ['Gi0/0/3', 1000000, 2000], ['Gi0/0/0', 1000000, 10]], ['ce-sud', ['Gi0/0/0', 1000000, 10], ['Gi0/0/2 (LAN)', 1000000, 10]]], w: 'Le délai de 2 000 µs est configuré sur une interface d\'entrée : il ne compte pas dans ce sens. Au retour, en revanche, il compterait. Une métrique EIGRP se lit toujours dans un sens.' },
], (b, r, done) => {
  const outs = [], cells = []; r.hops.forEach(([n, i, u]) => { if (i) cells.push({ n, d: 'entrée', i, out: false }); const c = { n, d: 'sortie', i: u, out: true }; cells.push(c); outs.push(c); });
  const min = Math.min(...outs.map(c => c.i[1])), sum = outs.reduce((a, c) => a + c.i[2], 0); let slow = null; const sel = new Set();
  b.innerHTML = `<div class="ig-g"><p>De <b>${r.hops[0][0]}</b> vers <code>${r.to}</code>. Coche les interfaces dont le <b>délai</b> compte, et désigne le <b>débit</b> qui limite le chemin.</p><div class="ig-path">${cells.map((c, j) => `<div class="ig-hop ${c.out ? 'out' : 'in'}"><small>${c.n} · ${c.d}</small><b>${esc(c.i[0])}</b><button type="button" class="ig-tog" data-d="${j}" aria-pressed="false">délai ${fr(c.i[2])} µs</button><button type="button" class="ig-tog" data-b="${j}" aria-pressed="false">débit ${fr(c.i[1] / 1000)} Mb/s</button></div>`).join('<span class="ig-arr" aria-hidden="true">›</span>')}</div><p class="ig-form" aria-live="polite"></p><button type="button" class="btn ig-ok">Calculer la métrique</button></div>`;
  const paint = () => { const d = [...sel].reduce((a, j) => a + cells[j].i[2], 0), bw = slow != null ? Math.floor(1e7 / cells[slow].i[1]) : '?'; $(b, '.ig-form').innerHTML = `256 × ( 10⁷ ÷ débit = <b>${bw}</b> &nbsp;+&nbsp; délai ÷ 10 = <b>${d / 10}</b> )`; }; paint();
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.d != null) { const j = +t.dataset.d, on = !sel.has(j); if (on) sel.add(j); else sel.delete(j); t.setAttribute('aria-pressed', on); t.classList.toggle('on', on); paint(); return; }
    if (t.dataset.b != null) { slow = +t.dataset.b; $$(b, '[data-b]').forEach(x => { const on = +x.dataset.b === slow; x.setAttribute('aria-pressed', on); x.classList.toggle('on', on); }); paint(); return; }
    if (!t.classList.contains('ig-ok')) return;
    const okD = [...sel].reduce((a, j) => a + cells[j].i[2], 0) === sum && [...sel].every(j => cells[j].out), okB = slow != null && cells[slow].i[1] === min, m = X.eMetric(K0, { bw: min, dly: sum });
    cells.forEach((c, j) => { if (c.out) $(b, `[data-d="${j}"]`).classList.add('right'); });
    lockAnd(b, okD && okB, `${okD ? '' : 'Seuls les délais des interfaces de <b>sortie</b>, dans le sens du trafic, s\'additionnent. '}${okB ? '' : 'Le débit retenu est le <b>plus petit</b> du chemin. '}256 × (${Math.floor(1e7 / min)} + ${sum / 10}) = <b>${m}</b>. ${r.w}`, done);
  });
}, solve, 'Débit : le plus petit du chemin. Délai : la somme des interfaces de sortie. Pas les autres.');

// ================================================================ 3. igFeas : successor, feasible successor ou ni l'un ni l'autre
const ROLES = [['S', 'Successor'], ['F', 'Feasible successor'], ['N', 'Ni l\'un ni l\'autre']];
W.igFeas = (el, o = {}, solve = () => {}) => rounds(el, [
  { v: [['ce-pont', 13568, 3072], ['ce-est', 18432, 7936], ['ce-sud', 3328, 3072]], w: 'FD = 3328. ce-pont annonce 3072 : inférieur à 3328, donc garanti sans boucle, même si son chemin total est quatre fois plus coûteux. ce-est annonce 7936 : il échoue.' },
  { v: [['r-haut', 5120, 5120 - 512], ['r-milieu', 5376, 5120], ['r-bas', 6144, 4864]], w: 'FD = 5120. r-milieu annonce exactement 5120 : la condition est <b>strictement</b> inférieur, il échoue, alors qu\'il est à peine moins bon. r-bas, plus cher au total, passe avec 4864.' },
  { v: [['r-a', 3072, 2816], ['r-b', 3072, 2816], ['r-c', 28416, 2816]], w: 'Deux successors à égalité : EIGRP installe les deux (répartition à coût égal). r-c est un feasible successor lent, mais immédiatement utilisable.' },
  { v: [['r-ouest', 130816, 128256], ['r-est', 131072, 130816]], w: 'FD = 130816. r-est annonce 130816, égal et non inférieur : aucun secours prêt. Si r-ouest tombe, le routeur devra interroger ses voisins.' },
], (b, r, done) => {
  const fd = Math.min(...r.v.map(x => x[1])), truth = r.v.map(([, m, rd]) => m === fd ? 'S' : rd < fd ? 'F' : 'N'), pick = r.v.map(() => null);
  b.innerHTML = `<div class="ig-g"><div class="ig-feas">${r.v.map(([n, m, rd], j) => `<div class="ig-fr"><div><b>${n}</b><code>via ${n} (${m}/${rd})</code></div><div class="ig-seg" role="group" aria-label="Rôle de ${n}">${ROLES.map(([k, l]) => `<button type="button" data-j="${j}" data-k="${k}" aria-pressed="false">${l}</button>`).join('')}</div></div>`).join('')}</div><button type="button" class="btn ig-ok">Valider</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.k) { const j = +t.dataset.j; pick[j] = t.dataset.k; $$(b, `[data-j="${j}"]`).forEach(x => { const on = x === t; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); return; }
    if (!t.classList.contains('ig-ok')) return; if (pick.includes(null)) { fb(el, false, 'Donne un rôle à chaque voisin avant de valider.'); return; } const ok = pick.every((p, j) => p === truth[j]);
    truth.forEach((k, j) => $(b, `[data-j="${j}"][data-k="${k}"]`).classList.add('right')); lockAnd(b, ok, r.w, done);
  });
}, solve, 'Entre parenthèses : (métrique par ce voisin / reported distance annoncée par ce voisin). Cherche d\'abord la FD.');

// ================================================================ 4. igVariance : régler le multiplicateur
W.igVariance = (el, o = {}, solve = () => {}) => rounds(el, [
  { p: [['ce-sud', 3328, 3072], ['ce-pont', 13568, 3072]], want: [0, 1], ask: 'Fais travailler les deux chemins, avec la plus petite variance.', w: '13568 ÷ 3328 = 4,08 : il faut 5. Avec 4, la limite est à 13312, juste en dessous.' },
  { p: [['r-a', 5120, 4608], ['r-b', 9728, 4864], ['r-c', 14336, 5888]], want: [0, 1], ask: 'Installe r-a et r-b.', w: '2 × 5120 = 10240 couvre r-b. r-c, lui, ne sera <b>jamais</b> installé : sa reported distance (5888) dépasse la FD. Aucune variance n\'y changera rien.' },
  { p: [['r-a', 4096, 3840], ['r-b', 7936, 3584], ['r-c', 12032, 3840]], want: [0, 1, 2], ask: 'Installe les trois chemins, sans excès.', w: '12032 ÷ 4096 = 2,94 : variance 3. Les trois passent la condition de faisabilité, il ne manquait que le multiplicateur.' },
], (b, r, done) => {
  const fd = Math.min(...r.p.map(x => x[1])), mx = Math.max(...r.p.map(x => x[1])) * 1.15, inst = v => r.p.map((x, i) => i).filter(i => r.p[i][1] === fd || (r.p[i][2] < fd && r.p[i][1] <= v * fd));
  let best = 1; while (inst(best).join() !== r.want.join() && best < 10) best++;
  b.innerHTML = `<div class="ig-g"><p>${r.ask}</p><label class="ig-rng">variance <b class="ig-v">1</b><input type="range" min="1" max="8" value="1" aria-label="Variance"></label><div class="ig-bars">${r.p.map(([n, m, rd]) => `<div class="ig-bar"><span><b>${n}</b> <code>${m}/${rd}</code></span><i><i style="width:${m / mx * 100}%"></i><em></em></i><small></small></div>`).join('')}</div><p class="ig-form" aria-live="polite"></p><button type="button" class="btn ig-ok">Valider</button></div>`;
  const inp = $(b, 'input'), paint = () => { const v = +inp.value, on = inst(v); $(b, '.ig-v').textContent = v; $$(b, '.ig-bar').forEach((x, i) => { x.classList.toggle('on', on.includes(i)); $(x, 'em').style.left = Math.min(100, v * fd / mx * 100) + '%'; $(x, 'small').textContent = r.p[i][1] === fd ? 'successor, installé' : r.p[i][2] >= fd ? 'refusé : RD ≥ FD' : on.includes(i) ? `installé, reçoit 1 part pour ${Math.floor(r.p[i][1] / fd)}` : 'feasible successor, hors limite'; }); $(b, '.ig-form').innerHTML = `Limite : ${v} × ${fd} = <b>${v * fd}</b>`; };
  inp.addEventListener('input', paint); paint();
  $(b, '.ig-ok').addEventListener('click', () => { if (b.dataset.lock) return; const v = +inp.value; lockAnd(b, v === best, (v === best ? '' : `Variance attendue : <b>${best}</b>. `) + r.w, done); });
}, solve, 'Le trait vertical est la limite : variance × FD. Un chemin est installé s\'il est à gauche du trait et s\'il passe la condition de faisabilité.');

// ================================================================ 5. igAdj : prédire l'état d'une adjacence
const OUT = ['Aucun voisin', 'Bloqué en EXSTART / EXCHANGE', 'FULL, mais aucune route par ce lien', 'FULL, et les routes arrivent'];
W.igAdj = (el, o = {}, solve = () => {}) => rounds(el, [
  { f: [['Area', '0', '0'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Type de réseau', 'POINT_TO_POINT', 'BROADCAST'], ['ip mtu', '1500', '1500']], a: 2, w: 'Les Hello sont identiques par défaut (10/40) : l\'adjacence monte. Mais un côté décrit un lien vers un routeur, l\'autre un segment avec DR : les LSA ne se raccordent pas, SPF s\'arrête là. Aucun message.' },
  { f: [['Area', '0', '0'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Type de réseau', 'POINT_TO_POINT', 'POINT_TO_POINT'], ['ip mtu', '1500', '1400']], a: 1, w: 'La MTU voyage dans les paquets DBD, après le 2-WAY : le côté à 1400 refuse ceux qui annoncent 1500, et l\'échange tourne en rond.' },
  { f: [['Area', '1', '1'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Type de réseau', 'BROADCAST', 'BROADCAST'], ['Processus', 'ospf 1', 'ospf 200']], a: 3, w: 'Le numéro de processus OSPF est local au routeur : 1 d\'un côté, 200 de l\'autre, aucune importance. En EIGRP, deux AS différents ne se verraient jamais.' },
  { f: [['Area', '0', '0'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Type de réseau', 'POINT_TO_POINT', 'POINT_TO_POINT'], ['passive-interface', 'non', 'oui']], a: 0, w: 'Une interface passive n\'émet ni n\'écoute les Hello. Le réseau du lien reste annoncé, ce qui trompe : tout a l\'air configuré.' },
  { f: [['Area', '0', '0'], ['Hello / Dead', '10 / 40', '30 / 120'], ['Type de réseau', 'BROADCAST', 'NON_BROADCAST'], ['ip mtu', '1500', '1500']], a: 0, w: 'NON_BROADCAST passe le Hello à 30 s : les timers ne correspondent plus, les Hello sont rejetés. Même symptôme avec point-to-multipoint. Le type agit ici par ricochet.' },
  { f: [['Adresse', '10.0.12.1/30', '10.0.12.2/29'], ['Area', '0', '0'], ['Hello / Dead', '10 / 40', '10 / 40'], ['Type de réseau', 'BROADCAST', 'BROADCAST']], a: 0, w: 'Sur un réseau broadcast, le masque annoncé dans le Hello doit être identique. La RFC 2328 demande de l\'ignorer sur un lien point-to-point, mais ici les deux côtés sont en broadcast.' },
], (b, r, done) => {
  b.innerHTML = `<div class="ig-g"><div class="ig-tw"><table class="ig-t"><thead><tr><th scope="col"><span class="ig-sr">Paramètre</span></th><th scope="col">core1</th><th scope="col">Voisin</th></tr></thead><tbody>${r.f.map(x => `<tr class="${x[1] !== x[2] ? 'dif' : ''}"><th scope="row">${x[0]}</th><td><code>${x[1]}</code></td><td><code>${x[2]}</code></td></tr>`).join('')}</tbody></table></div><div class="ig-opts">${OUT.map((t, j) => `<button type="button" class="opt" data-j="${j}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; const j = +t.dataset.j; $$(b, '[data-j]').forEach((x, i) => { if (i === r.a) x.classList.add('right'); else if (i === j) x.classList.add('wrong'); }); lockAnd(b, j === r.a, r.w, done); });
}, solve, 'Mêmes adresses de part et d\'autre sauf mention contraire. Que verras-tu dans show ip ospf neighbor, et dans la table ?');

// ================================================================ 6. igRange : le résumé juste, en IPv4 et en IPv6
W.igRange = (el, o = {}, solve = () => {}) => rounds(el, [
  { base: '10.2.16.0', n: ['10.2.16.0/24', '10.2.17.0/24', '10.2.18.0/24', '10.2.19.0/24'], a: 22, w: '16 à 19 : quatre réseaux alignés sur un multiple de 4, deux bits rendus : /22. C\'est le résumé du stade.' },
  { base: '10.3.8.0', n: ['10.3.8.0/24', '10.3.9.0/24', '10.3.13.0/24'], a: 21, w: 'De 8 à 13, les réseaux ne se suivent pas tous, mais le plus petit bloc commun va de 8 à 15 : /21. Il couvre aussi des réseaux absents : c\'est le rôle de la route Null0 de les jeter.' },
  { base: '10.2.32.0', n: ['10.2.32.0/24', '10.2.33.0/24'], a: 23, w: 'Deux réseaux alignés sur un multiple de 2 : /23. Un /22 annoncerait 34 et 35, qui ne sont pas à toi.' },
  { v6: 1, base: '2001:db8:a0:4000::', n: ['2001:db8:a0:4000::/64', '2001:db8:a0:4001::/64', '2001:db8:a0:400f::/64'], a: 60, w: 'Un chiffre hexadécimal vaut 4 bits : de :4000: à :400f:, seul le dernier chiffre varie. 64 − 4 = 60. Même logique qu\'en IPv4, sans calcul décimal.' },
], (b, r, done) => {
  const lo = r.v6 ? 48 : 16, hi = r.v6 ? 64 : 24, st = r.v6 ? 4 : 1;
  const block = l => r.v6 ? X.k6(X.p6(r.base), l) : X.pk(X.netOf(X.ip2n(r.base), X.len2mask(l)), X.len2mask(l));
  const cov = l => r.n.filter(p => r.v6 ? X.net6(X.pp6(p).n, l) === X.net6(X.p6(r.base), l) : X.netOf(X.ip2n(p.split('/')[0]), X.len2mask(l)) === X.netOf(X.ip2n(r.base), X.len2mask(l)));
  b.innerHTML = `<div class="ig-g"><p>Trouve le résumé <b>le plus précis</b> qui couvre tous ces réseaux.</p><label class="ig-rng">longueur <b class="ig-v"></b><input type="range" min="${lo}" max="${hi}" step="${st}" value="${hi}" aria-label="Longueur du préfixe"></label><p class="ig-block"><code></code></p><ul class="ig-nets">${r.n.map(p => `<li data-p="${p}"><code>${p}</code></li>`).join('')}</ul><p class="ig-form" aria-live="polite"></p><button type="button" class="btn ig-ok">Valider</button></div>`;
  const inp = $(b, 'input'), paint = () => { const l = +inp.value, c = cov(l), tot = 2 ** (hi - l); $(b, '.ig-v').textContent = '/' + l; $(b, '.ig-block code').textContent = `area 1 range ${r.v6 ? block(l) : block(l).split('/')[0] + ' ' + X.n2ip(X.len2mask(l))}`; $$(b, '.ig-nets li').forEach(x => x.classList.toggle('on', c.includes(x.dataset.p))); $(b, '.ig-form').innerHTML = `Couverts : <b>${c.length} / ${r.n.length}</b> · le bloc contient ${fr(tot)} réseau${tot > 1 ? 'x' : ''} /${hi}`; };
  inp.addEventListener('input', paint); paint();
  $(b, '.ig-ok').addEventListener('click', () => { if (b.dataset.lock) return; const l = +inp.value; lockAnd(b, l === r.a, (l === r.a ? '' : l > r.a ? `/${l} laisse des réseaux dehors. ` : `/${l} est trop large : un bloc plus précis suffit. `) + `Réponse : <code>${block(r.a)}</code>. ${r.w}`, done); });
}, solve, 'Déplace le curseur : un réseau couvert s\'allume.');

// ================================================================ 7. igArea : ce qui entre dans chaque type d'area
const GATE = [['3', 'LSA 3 détaillés', 'réseaux des autres areas'], ['5', 'LSA 5', 'externes du domaine'], ['7', 'LSA 7', 'externes importés sur place'], ['d', 'Défaut automatique', 'injectée par l\'ABR sans commande de plus']];
W.igArea = (el, o = {}, solve = () => {}) => rounds(el, [
  { t: 'Area normale', c: '(aucune commande)', a: '35', w: 'Elle reçoit tout : résumés inter-area et externes. Aucune défaut automatique, elle n\'en a pas besoin.' },
  { t: 'Stub', c: 'area 1 stub, sur tous ses routeurs', a: '3d', w: 'Les externes sont remplacés par une défaut que l\'ABR injecte de lui-même. Les réseaux des autres areas entrent encore.' },
  { t: 'Totally stubby', c: 'area 1 stub no-summary, sur l\'ABR', a: 'd', w: 'Il ne reste que l\'intra-area et la défaut. no-summary ne concerne que l\'ABR : lui seul fabrique les LSA 3.' },
  { t: 'NSSA', c: 'area 1 nssa, sur tous ses routeurs', a: '37', w: 'Comme une stub, mais un ASBR local peut importer des routes, en LSA 7. Et c\'est le piège : pas de défaut automatique, il faut la demander avec default-information-originate.' },
  { t: 'Totally NSSA', c: 'area 1 nssa no-summary, sur l\'ABR', a: '7d', w: 'Avec no-summary, l\'ABR doit bien laisser une sortie : il injecte une défaut, en LSA 3. Les externes locaux restent en LSA 7.' },
], (b, r, done) => {
  const on = new Set();
  b.innerHTML = `<div class="ig-g"><p class="ig-atitle"><b>${r.t}</b> <code>${r.c}</code></p><div class="ig-gates" role="group" aria-label="Ce qui entre dans l'area">${GATE.map(([k, l, d]) => `<button type="button" class="ig-gate" data-k="${k}" aria-pressed="false"><b>${l}</b><small>${d}</small><span>bloqué</span></button>`).join('')}</div><button type="button" class="btn ig-ok">Valider les portes</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.k) { const k = t.dataset.k, v = !on.has(k); if (v) on.add(k); else on.delete(k); t.classList.toggle('on', v); t.setAttribute('aria-pressed', v); $(t, 'span').textContent = v ? 'présent' : 'bloqué'; return; }
    const ok = GATE.every(([k]) => on.has(k) === r.a.includes(k)); $$(b, '.ig-gate').forEach(x => { if (on.has(x.dataset.k) !== r.a.includes(x.dataset.k)) x.classList.add('wrong'); });
    lockAnd(b, ok, (ok ? '' : `Présents : ${GATE.filter(([k]) => r.a.includes(k)).map(g => g[1]).join(', ')}. `) + r.w, done);
  });
}, solve, 'Ouvre les portes : que trouve-t-on dans la LSDB d\'un routeur interne de cette area ? Les LSA 1 et 2 y sont toujours.');
})(typeof window !== 'undefined' ? window : globalThis);

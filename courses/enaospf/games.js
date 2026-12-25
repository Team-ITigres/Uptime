/* Uptime — cours ENARSI OSPF : mini-jeux propres au cours. Les verdicts viennent du simulateur (authentification, type de
   réseau, préférence des routes) ou d'index, jamais d'une comparaison de libellés affichés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.OSX, { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
// verrouille une manche et rend le verdict
const lockAnd = (b, ok, why, done) => { b.dataset.lock = 1; $$(b, 'button,input,select').forEach(x => { x.disabled = true; }); done(ok, why); };
const press = (list, t) => list.forEach(x => { const on = x === t; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });

// ================================================================ 1. osTerm : un vrai terminal de mission, dans la leçon
// opts = { lab, on, solved?: true (solution de la mission déjà appliquée), pre?: [[routeur, commandes]], steps: [{ t, c(L, api, dernier) }], win? } ; dernier = { line, out }
W.osTerm = (el, o = {}, solve = () => {}) => {
  const spec = X.LABS.find(l => l.id === o.lab), L = X.createLab(spec); let sys = ''; // messages asynchrones de la dernière commande, avant que le terminal ne les vide
  const E = { ...X.engine, exec: (S, l) => { const r = X.engine.exec(S, l); sys = L.R[S.rn].out.join('\n'); return r; } }; let k = 0, last = { line: '', out: '' }, over = false;
  const sol = o.solved ? (spec.solOrder || Object.keys(spec.solution)).map(r => [r, spec.solution[r]]) : [];
  for (const [r, txt] of sol.concat(o.pre || [])) { const S = E.session(L, r); txt.split('\n').forEach(l => E.exec(S, l)); }
  for (const r of Object.values(L.R)) { r.out.length = 0; if (o.solved) r.log = r.log.filter(l => /ADJCHG/.test(l)); } L.ev.length = 0;
  el.innerHTML = `<div class="game os-g os-term"><ol class="os-steps">${o.steps.map((s, i) => `<li data-i="${i}">${s.t}</li>`).join('')}</ol><div class="os-mount"></div><div class="gfb"></div></div>`;
  const paint = () => $$(el, '.os-steps li').forEach((li, i) => { li.classList.toggle('y', i < k); li.classList.toggle('now', i === k); if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  const check = () => {
    if (over) return; let moved = false;
    while (k < o.steps.length) { let v = false; try { v = !!o.steps[k].c(L, X.api, last); } catch (e) { v = false; } if (!v) break; k++; moved = true; last = { line: '', out: '' }; }
    if (!moved) return; paint();
    if (k === o.steps.length) { over = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } else fb(el, true, `Étape ${k} validée. Suivante : ${o.steps[k].t}`);
  };
  const mount = $(el, '.os-mount'), T = G.Uptime && G.Uptime.term;
  if (T && T.create) {
    const t = T.create({ E, L, name: o.on, banner: `${o.on} : même simulateur que les missions. Tape « enable » pour commencer.`, onCommand: (line, res) => { last = { line: String(line).trim(), out: ((res && res.out) || '') + '\n' + sys }; check(); }, onActivity: () => {} });
    mount.appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else { // repli hors de l'application
    const S = E.session(L, o.on); mount.innerHTML = '<pre></pre><input aria-label="Commande">'; const inp = $(mount, 'input');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = E.exec(S, inp.value); last = { line: inp.value.trim(), out: r.out || '' }; $(mount, 'pre').textContent += E.prompt(S) + inp.value + '\n' + last.out + '\n'; inp.value = ''; check(); });
  }
  paint(); fb(el, true, 'Les étapes se cochent toutes seules. « ? » et Tab fonctionnent comme sur un vrai routeur.');
};

// ================================================================ 2. osRead : trouver la ligne qui trahit
// rounds: [{ p: question, cmd: commande, out: [lignes], a: index de la ligne (ou liste d'index), w: explication }]
W.osRead = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a);
  b.innerHTML = `<div class="os-g"><p>${r.p}</p><div class="os-out" role="group" aria-label="Sortie de la commande"><div class="os-cmd">${esc(r.cmd)}</div>${r.out.map((l, i) => `<button type="button" data-i="${i}">${esc(l) || ' '}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i, ok = A.includes(i); $$(b, '[data-i]').forEach((x, j) => { if (A.includes(j)) x.classList.add('right'); else if (j === i) x.classList.add('wrong'); }); lockAnd(b, ok, r.w, done); });
}, solve, o.intro || 'Clique sur la ligne qui répond à la question. Une seule te donne la preuve.');

// ================================================================ 3. osAuth : retrouver la clé du voisin d'après le debug
const IDS = [1, 5, 10], ALG = ['hmac-sha-1', 'hmac-sha-256', 'hmac-sha-512'], STR = ['Derby2025', 'Derby2026'];
W.osAuth = (el, o = {}, solve = () => {}) => rounds(el, [
  { you: { auth: 'null', id: 1, alg: 0, str: 1 }, him: { id: 1, alg: 1, str: 1 }, w: 'Type 0 contre type 2 : ton interface n\'était pas authentifiée du tout. Le reste de la key chain ne servait à rien tant que l\'interface ne la citait pas.' },
  { you: { auth: 'kc', id: 1, alg: 1, str: 1 }, him: { id: 10, alg: 1, str: 1 }, w: 'Le message donne le numéro de la clé <b>reçue</b>. Une key chain contient plusieurs clés : c\'est leur numéro, transmis dans le paquet, qui dit laquelle utiliser.' },
  { you: { auth: 'kc', id: 5, alg: 0, str: 0 }, him: { id: 5, alg: 2, str: 1 }, w: 'Bon numéro, mais l\'empreinte ne correspond pas : soit le texte, soit l\'algorithme, soit les deux. Le message ne tranche pas. Sur un vrai réseau, on retape la clé des deux côtés plutôt que de deviner.' },
], (b, r, done) => {
  const y = { ...r.you }; let n = 0; const seg = (k, vals, lab) => `<div class="os-row"><span>${lab}</span><div class="os-seg" role="group" aria-label="${lab}">${vals.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div></div>`;
  b.innerHTML = `<div class="os-g"><p>Tu n'as pas accès au routeur d'en face, géré par Ondalis. Règle <b>ton</b> côté jusqu'à ce que l'adjacence monte.</p><div class="os-box">${seg('auth', [['null', 'aucune'], ['kc', 'key-chain']], 'Sur l\'interface')}${seg('id', IDS.map(v => [v, v]), 'Numéro de clé')}${seg('alg', ALG.map((t, v) => [v, t]), 'Algorithme')}${seg('str', STR.map((t, v) => [v, t]), 'key-string')}</div><pre class="os-log" aria-live="polite"></pre><p class="os-sr" aria-live="polite"></p></div>`;
  const cr = z => z.auth === 'null' ? { t: 0 } : { t: 2, style: 'kc', keys: { [z.id]: ALG[z.alg] + '|' + STR[z.str] } };
  const paint = first => {
    for (const k of ['auth', 'id', 'alg', 'str']) press($$(b, `[data-k="${k}"]`), $(b, `[data-k="${k}"][data-v="${y[k]}"]`)); const f = X.authFail(cr(y), cr(r.him)), log = $(b, '.os-log');
    log.className = 'os-log ' + (f ? 'ko' : 'ok'); log.textContent = f ? `debug ip ospf adj\nOSPF-1 ADJ   Gi0/0/0: Rcv pkt from 10.0.9.2 : ${f.txt}` : '%OSPF-5-ADJCHG: Process 1, Nbr 10.255.0.9 on GigabitEthernet0/0/0 from LOADING to FULL, Loading Done';
    if (!f && !first) lockAnd(b, true, `Trouvé en ${n} réglage${n > 1 ? 's' : ''}. ${r.w}`, done);
  };
  b.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t || b.dataset.lock) return; const v = t.dataset.k === 'auth' ? t.dataset.v : +t.dataset.v; if (y[t.dataset.k] === v) return; y[t.dataset.k] = v; n++; paint(); }); paint(true);
}, solve, 'Le debug ne donne pas la réponse, il élimine des hypothèses. Lis-le après chaque réglage.');

// ================================================================ 4. osCloud : décrire un nuage hub and spoke
const CT = [['broadcast', 'broadcast'], ['non-broadcast', 'non-broadcast'], ['point-to-multipoint non-broadcast', 'point-to-multipoint non-broadcast']], LEAF = [['rt-stade', '10.0.50.2'], ['rt-boutique', '10.0.50.3'], ['rt-depot', '10.0.50.5']];
W.osCloud = (el, o = {}, solve = () => {}) => rounds(el, [
  { goal: 'Tous les sites sont FULL avec le siège, et le <b>siège est DR</b>.', ok: s => s.full.every(Boolean) && s.dr, w: 'Priorité 0 sur chaque feuille : elles ne peuvent plus voler le rôle. Le siège, seul à entendre tout le monde, devient DR. Mais regarde la matrice : les sites ne se joignent toujours pas entre eux.' },
  { goal: 'Tous les sites se joignent, <b>y compris entre eux</b>.', ok: s => s.all, w: 'En point-to-multipoint, plus de DR : le siège décrit un lien vers chaque site, et le prochain saut entre deux feuilles devient le siège. Un neighbor par site reste nécessaire, car le multicast ne passe pas.' },
], (b, r, done) => {
  const st = { type: 'broadcast', nb: new Set(), p0: false };
  b.innerHTML = `<div class="os-g"><p><b>But :</b> ${r.goal}</p><div class="os-box"><div class="os-row"><span>Type de réseau, partout</span><div class="os-seg" role="group" aria-label="Type de réseau">${CT.map(([v, t]) => `<button type="button" data-t="${v}">${t}</button>`).join('')}</div></div><div class="os-row"><span>neighbor, sur rt-siege</span><div class="os-seg" role="group" aria-label="Voisins déclarés">${LEAF.map(([n, ip]) => `<button type="button" data-n="${ip}" aria-pressed="false">${ip}</button>`).join('')}</div></div><div class="os-row"><span>Priorité des sites</span><div class="os-seg" role="group" aria-label="Priorité des sites"><button type="button" data-p="1">1</button><button type="button" data-p="0">0</button></div></div></div><div class="os-tw"><table class="os-mat"><thead></thead><tbody></tbody></table></div><p class="os-form" aria-live="polite"></p></div>`;
  const run = () => {
    const spec = X.LABS[1], L = X.createLab(spec), cmd = (n, t) => { const S = X.session(L, n); S.mode = 'conf'; t.forEach(l => X.exec(S, l)); };
    cmd('rt-siege', ['router ospf 1', ...LEAF.map(([, ip]) => `no neighbor ${ip}`), ...[...st.nb].map(ip => `neighbor ${ip}`), 'interface g0/0/0', 'ip ospf network ' + st.type]);
    for (const [n] of LEAF) cmd(n, ['interface g0/0/0', 'ip ospf network ' + st.type, 'ip ospf priority ' + (st.p0 ? 0 : 1)]); L.st.dr.o2 = {}; X.compute(L);
    const A = X.api, LAN = { 'rt-siege': '10.1.20.1', 'rt-stade': '10.2.10.1', 'rt-boutique': '10.3.10.1', 'rt-depot': '10.6.10.1' }, N = Object.keys(LAN), m = N.map(a => N.map(z => a === z ? null : A.ping(L, a, LAN[z], LAN[a])));
    const s = { full: LEAF.map(([n]) => A.nbr(L, 'rt-siege', n) === 'FULL'), dr: A.role(L, 'rt-siege', 'Gi0/0/0') === 'DR', all: m.flat().every(v => v !== false) }, nm = n => n.replace('rt-', '');
    $(b, 'thead').innerHTML = `<tr><th scope="col">ping de… vers</th>${N.map(n => `<th scope="col">${nm(n)}</th>`).join('')}</tr>`; $(b, 'tbody').innerHTML = N.map((n, i) => `<tr><th scope="row">${nm(n)}</th>${m[i].map(v => v === null ? '<td>·</td>' : `<td class="${v ? 'y' : 'n'}">${v ? 'répond' : 'muet'}</td>`).join('')}</tr>`).join('');
    const role = A.role(L, 'rt-siege', 'Gi0/0/0'); $(b, '.os-form').innerHTML = `Voisins FULL du siège : <b>${s.full.filter(Boolean).length} / 3</b> · rôle du siège : <b>${{ DR: 'DR', BDR: 'BDR', DROTH: 'DROTHER', P2MP: 'aucun DR' }[role] || role}</b>`;
    press($$(b, '[data-t]'), $(b, `[data-t="${st.type}"]`)); press($$(b, '[data-p]'), $(b, `[data-p="${st.p0 ? 0 : 1}"]`)); $$(b, '[data-n]').forEach(x => { const on = st.nb.has(x.dataset.n); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); return s;
  };
  b.addEventListener('click', e => { const t = e.target.closest('button'); if (!t || b.dataset.lock) return; const d = t.dataset; if (d.t) st.type = d.t; else if (d.p) st.p0 = d.p === '0'; else if (d.n) { if (st.nb.has(d.n)) st.nb.delete(d.n); else st.nb.add(d.n); } else return; if (r.ok(run())) lockAnd(b, true, r.w, done); }); run();
}, solve, 'Chaque réglage est joué par le vrai simulateur : la matrice montre qui joint qui.');

// ================================================================ 5. osRole : internal, backbone, ABR, ASBR
const RL = [['i', 'internal router'], ['b', 'backbone router'], ['a', 'ABR'], ['s', 'ASBR']];
const NODES = { R1: [90, 115], R2: [235, 115], R3: [380, 60], R4: [525, 115], R5: [670, 115], R6: [380, 170] };
W.osRole = (el, o = {}, solve = () => {}) => rounds(el, [
  { n: 'R1', a: 'i', w: 'Toutes ses interfaces sont dans l\'area 1 : c\'est un internal router, rien de plus.' },
  { n: 'R2', a: 'ba', w: 'Un pied dans l\'area 1, un dans l\'area 0 : ABR. Et comme il touche l\'area 0, c\'est aussi un backbone router. Les rôles se cumulent.' },
  { n: 'R3', a: 'ib', w: 'Il n\'a que des interfaces de l\'area 0 : internal router <i>et</i> backbone router. Un backbone router n\'est pas forcément une frontière.' },
  { n: 'R4', a: 'bas', w: 'Trois rôles d\'un coup : il touche l\'area 0, relie l\'area 2 et importe des routes statiques. Un seul oubli, et tu cherches la traduction au mauvais endroit.' },
  { n: 'R5', a: 'is', w: 'Interne à l\'area 2, et ASBR puisqu\'il redistribue. Si l\'area 2 devenait une NSSA, c\'est lui qui écrirait les LSA 7.' },
], (b, r, done) => {
  const on = new Set(), ln = (a, z) => `<line x1="${NODES[a][0]}" y1="${NODES[a][1]}" x2="${NODES[z][0]}" y2="${NODES[z][1]}" class="ln"/>`;
  b.innerHTML = `<div class="os-g"><div class="os-map"><svg viewBox="0 0 760 236" role="img" aria-label="Schéma : R1 et R2 dans l'area 1 ; R2, R3, R4 et R6 dans l'area 0 ; R4 et R5 dans l'area 2. R4 et R5 redistribuent des routes statiques."><rect x="20" y="30" width="245" height="176" rx="20" class="zo"/><rect x="205" y="12" width="350" height="212" rx="20" class="zo z0"/><rect x="495" y="30" width="245" height="176" rx="20" class="zo"/><text x="80" y="54">Area 1</text><text x="455" y="36">Area 0</text><text x="680" y="54">Area 2</text>${ln('R1', 'R2')}${ln('R2', 'R3')}${ln('R3', 'R4')}${ln('R4', 'R5')}${ln('R2', 'R6')}${ln('R6', 'R4')}${Object.entries(NODES).map(([n, [x, y]]) => `<circle cx="${x}" cy="${y}" r="24" class="nd ${n === r.n ? 'sel' : ''}"/><text x="${x}" y="${y + 5}" class="${n === r.n ? 'inv' : ''}">${n}</text>`).join('')}<text x="525" y="160" class="sm">+ statiques</text><text x="670" y="160" class="sm">+ statiques</text></svg></div><p>Coche <b>tous</b> les rôles de <b>${r.n}</b>.</p><div class="os-seg" role="group" aria-label="Rôles de ${r.n}">${RL.map(([k, t]) => `<button type="button" data-r="${k}" aria-pressed="false">${t}</button>`).join('')}</div><button type="button" class="btn os-ok">Valider</button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('button'); if (!t || b.dataset.lock) return; const k = t.dataset.r; if (k) { if (on.has(k)) on.delete(k); else on.add(k); t.classList.toggle('on', on.has(k)); t.setAttribute('aria-pressed', on.has(k)); return; } const ok = RL.every(([z]) => on.has(z) === r.a.includes(z)); $$(b, '[data-r]').forEach(x => { if (r.a.includes(x.dataset.r)) x.classList.add('right'); else if (on.has(x.dataset.r)) x.classList.add('wrong'); }); lockAnd(b, ok, r.w, done); });
}, solve, 'Un routeur peut porter plusieurs rôles à la fois.');

// ================================================================ 6. osTrip : le trajet d'une route externe, area par area
const LT = [['7', 'LSA 7'], ['5', 'LSA 5'], ['3', 'LSA 3, défaut'], ['x', 'rien']];
W.osTrip = (el, o = {}, solve = () => {}) => rounds(el, [
  { t: 'rt-stade, dans l\'area 1 (NSSA), importe <code>172.20.8.0/24</code>.', s: [['Area 1', 'NSSA, là où la route est importée', '7'], ['Area 0', 'le backbone', '5'], ['Area 2', 'normale', '5'], ['Area 3', 'stub', '3']], w: 'LSA 7 dans la NSSA, traduit en LSA 5 par l\'ABR, inondé dans les areas normales. La stub refuse les LSA 5 : elle ne reçoit que sa route par défaut, en LSA 3.' },
  { t: 'rt-siege, dans l\'<b>area 0</b>, importe <code>172.16.50.0/24</code>.', s: [['Area 0', 'là où la route est importée', '5'], ['Area 1', 'NSSA simple, sans autre option', 'x'], ['Area 2', 'normale', '5'], ['Area 3', 'totally stubby', '3']], w: 'Une NSSA bloque les LSA 5 comme une stub, mais elle n\'injecte <b>rien</b> à la place si on ne le demande pas. C\'est la panne la plus fréquente de ce type d\'area.' },
  { t: 'core1, <b>ABR</b> entre l\'area 0 et l\'area 1 (NSSA), importe lui-même <code>192.168.40.0/24</code>, sans option particulière.', s: [['Area 0', 'le backbone', '5'], ['Area 1', 'NSSA', '7']], w: 'L\'ABR est aussi ASBR : il écrit un LSA 5 côté area 0 et un LSA 7 côté NSSA. Pour garder la NSSA légère, on ajoute <code>area 1 nssa no-redistribution</code>.' },
], (b, r, done) => {
  const pick = r.s.map(() => null);
  b.innerHTML = `<div class="os-g"><p>${r.t}</p><div class="os-trip">${r.s.map(([n, d], i) => `<div class="os-stop"><div><b>${n}</b><small>${d}</small></div><div class="os-seg" role="group" aria-label="${n}">${LT.map(([k, t]) => `<button type="button" data-i="${i}" data-l="${k}" aria-pressed="false">${t}</button>`).join('')}</div></div>`).join('')}</div><button type="button" class="btn os-ok">Valider le trajet</button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('button'); if (!t || b.dataset.lock) return; if (t.dataset.l) { pick[+t.dataset.i] = t.dataset.l; press($$(b, `[data-i="${t.dataset.i}"]`), t); return; } if (pick.includes(null)) { fb(el, false, 'Choisis une réponse pour chaque area avant de valider.'); return; } r.s.forEach((z, i) => { $(b, `[data-i="${i}"][data-l="${z[2]}"]`).classList.add('right'); if (pick[i] !== z[2]) $(b, `[data-i="${i}"][data-l="${pick[i]}"]`).classList.add('wrong'); }); lockAnd(b, pick.every((p, i) => p === r.s[i][2]), r.w, done); });
}, solve, 'Sous quelle forme cette route (ou de quoi l\'atteindre) existe-t-elle dans la LSDB de chaque area ?');

// ================================================================ 7. osPref : quelle route entre dans la table ?
const RK = { O: 1, 'O IA': 2, 'O E1': 3, 'O N1': 3, 'O E2': 4, 'O N2': 4 };
W.osPref = (el, o = {}, solve = () => {}) => rounds(el, [
  { p: '10.2.10.0/24', c: [['O', 2100, null, 'par le pont radio'], ['O IA', 210, null, 'par la dorsale à 10 Gb/s']], w: 'Intra-area d\'abord, quel que soit le coût. C\'est exactement la panne du pont radio.' },
  { p: '172.16.50.0/24', c: [['O E2', 10, 12, 'annoncée par core2'], ['O E1', 520, null, 'annoncée par rt-siege, 500 + 20'], ['O E2', 20, 2, 'annoncée par core1']], w: 'Le type 1 bat le type 2, même à 520 contre 10. Un <code>metric-type</code> oublié sur un seul ASBR suffit à renverser le choix.' },
  { p: '0.0.0.0/0', c: [['O E2', 1, 30, 'par core2, coût 30 jusqu\'à lui'], ['O E2', 1, 11, 'par core1, coût 11 jusqu\'à lui']], w: 'Même type, même métrique : le <b>forward metric</b>, le coût jusqu\'à l\'ASBR, départage. Il n\'est pas affiché dans la table, mais <code>show ip route 0.0.0.0</code> le montre.' },
  { p: '192.168.40.0/24', c: [['O E1', 60, null, 'LSA 5'], ['O N1', 45, null, 'LSA 7'], ['O E2', 20, 5, 'LSA 5']], w: 'E1 et N1 sont au même rang : entre eux, c\'est le coût. N1 à 45 bat E1 à 60, et les deux battent E2.' },
  { p: '10.9.0.0/16', c: [['O IA', 40, null, 'résumé de l\'area 3'], ['O E1', 12, null, 'externe'], ['O IA', 35, null, 'autre ABR de l\'area 3']], w: 'Deux inter-area : le moins cher des deux. L\'externe, à 12, n\'est même pas regardée.' },
], (b, r, done) => {
  const v = c => RK[c[0]] * 1e9 + c[1] * 1e4 + (c[2] || 0), best = r.c.reduce((m, c, i) => v(c) < v(r.c[m]) ? i : m, 0);
  b.innerHTML = `<div class="os-g"><p>Vers <code>${r.p}</code>, OSPF connaît ces chemins. Lequel entre dans la table de routage ?</p><div class="os-cand">${r.c.map(([k, c, f, d], i) => `<button type="button" data-i="${i}"><b>${k}</b><span><code>métrique ${c}${f != null ? `, forward metric ${f}` : ''}</code><br>${d}</span></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; $$(b, '[data-i]')[best].classList.add('right'); if (i !== best) t.classList.add('wrong'); lockAnd(b, i === best, r.w, done); });
}, solve, 'Le type d\'abord, le coût ensuite. Attention, l\'œil va toujours au plus petit nombre.');

// ================================================================ 8. osVl : tendre un virtual link
const VR = { core2: ['10.255.0.12', '10.0.123.1'], 'rt-boutique': ['10.255.0.33', '10.0.123.2'], 'rt-depot': ['10.255.0.5', '10.0.135.2'] };
W.osVl = (el, o = {}, solve = () => {}) => rounds(el, [
  { t: 'L\'area 3 est accrochée à rt-boutique. Écris la commande des deux extrémités.', ends: ['core2', 'rt-boutique'], area: '2', w: 'Une ligne sur chaque ABR, la même area de transit, et le router-ID de l\'autre. L\'adresse de l\'interface ne convient pas : le virtual link ne vise pas une interface, il vise un routeur.' },
], (b, r, done) => {
  const ids = Object.values(VR).flat(), sel = (n, k, opts, lab) => `<select class="os-sel" data-n="${n}" data-k="${k}" aria-label="${lab}, sur ${n}"><option value="">${k === 'a' ? 'area ?' : 'router-ID ?'}</option>${opts.map(v => `<option>${v}</option>`).join('')}</select>`;
  b.innerHTML = `<div class="os-g"><div class="os-map"><svg viewBox="0 0 760 190" role="img" aria-label="Schéma : core1 et core2 dans l'area 0, core2 et rt-boutique dans l'area 2, rt-boutique et rt-depot dans l'area 3."><rect x="14" y="14" width="292" height="162" rx="20" class="zo z0"/><rect x="236" y="24" width="292" height="142" rx="20" class="zo"/><rect x="456" y="14" width="292" height="162" rx="20" class="zo"/><text x="60" y="38">Area 0</text><text x="380" y="48">Area 2</text><text x="700" y="38">Area 3</text><line x1="90" y1="95" x2="270" y2="95" class="ln"/><line x1="270" y1="95" x2="490" y2="95" class="ln"/><line x1="490" y1="95" x2="670" y2="95" class="ln"/>${[['core1', 90, '10.255.0.11'], ['core2', 270, '10.255.0.12'], ['rt-boutique', 490, '10.255.0.33'], ['rt-depot', 670, '10.255.0.5']].map(([n, x, id]) => `<circle cx="${x}" cy="95" r="20" class="nd ${r.ends.includes(n) ? 'sel' : ''}"/><text x="${x}" y="136">${n}</text><text x="${x}" y="153" class="sm">${id}</text>`).join('')}<text x="336" y="84" class="sm">10.0.123.1</text><text x="424" y="84" class="sm">10.0.123.2</text></svg></div><p>${r.t}</p>${r.ends.map(n => `<div class="os-box"><div class="os-line"><b>${n}(config-router)#</b> area ${sel(n, 'a', ['0', '2', '3'], 'Area')} virtual-link ${sel(n, 'r', ids, 'Router-ID')}</div></div>`).join('')}<pre class="os-log" aria-live="polite">show ip ospf virtual-links\nAucun virtual link configuré.</pre></div>`;
  const val = (n, k) => $(b, `[data-n="${n}"][data-k="${k}"]`).value;
  b.addEventListener('change', () => {
    if (b.dataset.lock) return; const log = $(b, '.os-log'), out = r.ends.map((n, i) => { const a = val(n, 'a'), id = val(n, 'r'), want = VR[r.ends[1 - i]][0]; if (!a || !id) return [null, `${n} : commande incomplète.`]; if (a === '0') return [false, `${n} : % OSPF: Area 0 can not be a transit area`]; if (a !== r.area) return [false, `${n} : l'area ${a} ne relie pas les deux extrémités.`]; if (id === want) return [true, `${n} : vise le router-ID de ${r.ends[1 - i]}.`]; return [false, `${n} : Virtual Link OSPF_VL0 to router ${id} is down${ids.indexOf(id) % 2 ? ' (c\'est une adresse d\'interface)' : ''}`]; });
    const ok = out.every(z => z[0]); log.className = 'os-log ' + (ok ? 'ok' : out.some(z => z[0] === false) ? 'ko' : ''); log.textContent = out.map(z => z[1]).join('\n') + (ok ? '\nVirtual Link OSPF_VL0 is up, Adjacency State FULL' : ''); if (ok) lockAnd(b, true, r.w, done);
  });
}, solve, 'Deux ABR, une area de transit, deux router-ID. Le journal réagit à chaque choix.');
})(typeof window !== 'undefined' ? window : globalThis);

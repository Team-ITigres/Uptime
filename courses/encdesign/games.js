/* Uptime — cours ENCDESIGN : mini-jeux. Terminal guidé, topologie que l'on débranche et lecture de sorties utilisent le
   vrai simulateur du cours (G.EDS) ; nombre de câbles, sursouscription et effets d'une bascule sont calculés. */
(function (G) {
'use strict';
const X = G.EDS, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES, LABS = X.LABS;
const $ = (r, s) => r.querySelector(s);

// ================================================================ réseaux partagés par les leçons
/* Les leçons rejouent les réseaux des missions, dans leur état de départ ou une fois la solution appliquée. */
const NET = X.NET = {};
const byN = n => LABS.find(l => l.n === n);
const start = n => () => E.createLab(byN(n));
const solved = n => () => { const lab = byN(n), L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) { const S = E.session(L, r); for (const l of lab.solution[r].split('\n')) E.exec(S, l); } for (let k = 0; k < 8; k++) E.tick(L, 5000); for (const r of Object.values(L.R)) r.out.length = 0; L.R = {}; return L; };
for (let n = 1; n <= 8; n++) { NET['s' + n] = start(n); NET['f' + n] = solved(n); }
const p2p = (i, ip) => `interface ${i}\n no switchport\n ip address ${ip} 255.255.255.252\n ip ospf network point-to-point\n ip ospf 1 area 0`;
// une petite fabric : quatre feuilles, trois épines, tout est routé
NET.fabric = () => {
  const ch = {}, links = [], cfg = {}, sp = [1, 2, 3], lf = [1, 2, 3, 4], A = {}; const add = (d, t) => { (A[d] ||= []).push(t); };
  for (const s of sp) { ch['spine0' + s] = 'C9500'; add('spine0' + s, `hostname spine0${s}\nip routing\ninterface Loopback0\n ip address 10.30.255.${s} 255.255.255.255\n ip ospf 1 area 0`); }
  for (const l of lf) { ch['leaf0' + l] = 'C9500'; add('leaf0' + l, `hostname leaf0${l}\nip routing\ninterface Loopback0\n ip address 10.30.255.${10 + l} 255.255.255.255\n ip ospf 1 area 0`); }
  let k = 0; for (const l of lf) for (const s of sp) { const b = 4 * k++; links.push([`leaf0${l}:Te*/0/${s}`, `spine0${s}:Te*/0/${l}`]); add('leaf0' + l, p2p('Te1/0/' + s, '10.30.0.' + (b + 2))); add('spine0' + s, p2p('Te1/0/' + l, '10.30.0.' + (b + 1))); }
  for (const l of [1, 4]) add('leaf0' + l, `vlan ${l}0\ninterface Te1/0/9\n switchport mode access\n switchport access vlan ${l}0\ninterface Vlan${l}0\n ip address 10.30.${l}0.1 255.255.255.0\n ip ospf 1 area 0\n no shutdown`);
  for (const d of Object.keys(ch)) { const n = d.startsWith('leaf') ? sp : lf; cfg[d] = A[d].join('\n') + `\nrouter ospf 1\n auto-cost reference-bandwidth 100000\n passive-interface default\n${n.map(i => ' no passive-interface Te1/0/' + i).join('\n')}`; }
  return E.createLab({ id: 'fabric', net: { ch, links, cfg, hosts: { 'hv-01': { ip: '10.30.10.11/24', gw: '10.30.10.1', at: 'leaf01:Te*/0/9' }, 'hv-04': { ip: '10.30.40.11/24', gw: '10.30.40.1', at: 'leaf04:Te*/0/9' } } } });
};
const POS = X.POS = { fabric: { spine01: [180, 60], spine02: [380, 60], spine03: [580, 60], leaf01: [110, 220], leaf02: [290, 220], leaf03: [470, 220], leaf04: [650, 220], 'hv-01': [110, 330], 'hv-04': [650, 330] } };
for (const l of LABS) POS[l.n] = l.pos;
// sortie réelle d'une commande sur l'un de ces réseaux
X.sortie = (net, dev, cmd, before) => { const L = net(), S = E.session(L, dev); E.exec(S, 'enable'); for (const c of before || []) E.exec(S, c); return (E.exec(S, cmd).out || '').replace(/^\n+|\n+$/g, ''); };
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 1. terminal guidé
/* opts = { net: () => L, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out, ok } */
W.edsIos = (el, o = {}, solve = () => {}) => {
  const L = o.net(), devs = o.devs || Object.keys(L.CH), T = {}; let cur = devs[0], k = 0, done = false;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (o.priv !== false && !!L.CH[n]) E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="eds-g"><div class="eds-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="eds-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="eds-term"><pre class="eds-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="eds-line"><span class="eds-pr"></span><input type="text" class="eds-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="eds-row"><button type="button" class="btn ghost eds-hint">Montre-moi la commande</button><span class="eds-steps"></span></div></div>`;
  const scr = $(el, '.eds-scr'), inp = $(el, '.eds-in'), pr = $(el, '.eds-pr'), task = $(el, '.eds-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S); el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.eds-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.eds-hint').hidden = done;
    task.innerHTML = done ? `<b>Bravo.</b> ${o.end || 'Tu peux continuer à explorer ce terminal, ou passer à la suite.'}` : `${o.steps[k].dev && devs.length > 1 ? `<b>${o.steps[k].dev}</b> · ` : ''}${o.steps[k].t}`;
  };
  const run = cmd => {
    const t = T[cur], p = t.ask || E.prompt(t.S); t.buf += p + cmd + '\n'; if (cmd.trim()) t.h.push(cmd); t.p = -1; const r = E.exec(t.S, cmd) || {}; t.ask = r.ask || null; if (r.clear) t.buf = ''; if (r.out) t.buf += r.out.replace(/\n+$/, '') + '\n';
    const a = (L.R[cur] && L.R[cur].out.splice(0)) || []; if (a.length) t.buf += a.join('\n') + '\n'; for (const n of devs) if (n !== cur && L.R[n]) L.R[n].out.length = 0;
    const last = { dev: cur, cmd: cmd.trim(), out: r.out || '', ok: !/^% |^%[A-Z][a-z]|\^\n/m.test(r.out || '') };
    while (!done && k < o.steps.length) { const s = o.steps[k]; let y = false; try { y = !!s.c(L, E.api, last); } catch (e) { y = false; } if (!y) break; k++; if (k < o.steps.length && o.steps[k].dev && o.steps[k].dev !== cur && devs.includes(o.steps[k].dev)) { cur = o.steps[k].dev; break; } if (o.steps[k] && !o.steps[k].state) break; }
    if (k >= o.steps.length && !done) { done = true; solve(); } draw();
  };
  inp.addEventListener('keydown', e => {
    const t = T[cur]; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; run(v); } else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); const c = E.complete(t.S, inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && t.S.kind === 'ios') { e.preventDefault(); t.buf += (t.ask || E.prompt(t.S)) + inp.value + '?\n' + E.help(t.S, inp.value) + '\n'; draw(); } else if (e.key === 'ArrowUp' && t.h.length) { e.preventDefault(); t.p = t.p < 0 ? t.h.length - 1 : Math.max(0, t.p - 1); inp.value = t.h[t.p]; }
  });
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.eds-hint')) { const s = o.steps[k]; if (s.dev && devs.includes(s.dev)) cur = s.dev; draw(); inp.value = s.sol; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.eds = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, cmd, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.edsLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="eds-g"><p>${r.p}</p><div class="eds-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="eds-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="eds-ln" data-i="${i}">${esc(x)}</button>` : '<div class="eds-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('eds-good'); }); if (i !== good) t.classList.add('eds-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');


// ================================================================ 3. débrancher pour voir
/* opts = { net, pos, h, flows: [[a, b, libellé]], find: 'spof' | n, skip, labels } : cliquer un équipement ou un câble le met en panne.
   Sans « need », il faut trouver tous les éléments dont la perte coupe un flux ; avec « need: n », essayer n pannes. */
W.edsPanne = (el, o = {}, solve = () => {}) => {
  const L = o.net(), pos = typeof o.pos === 'object' ? o.pos : POS[o.pos], h = o.h || 420, kinds = o.only || ['ch', 'link', 'sup'], F = X.faults(L).filter(f => kinds.includes(f.k) && !(f.k === 'ch' && (o.skip || []).includes(f.c)));
  const bad = f => !X.what(L, f.f, M => o.flows.every(([a, b]) => X.flow(M, a, b).ok)), S = F.filter(bad), found = new Set(), tried = new Set(); let cur = null, won = false; const lab = { pos, h, routers: {}, ifn: false };
  el.innerHTML = `<div class="eds-g"><div class="eds-topo"><svg class="tsvg" role="img" aria-label="Schéma du réseau"></svg></div><div class="eds-info" aria-live="polite"></div><div class="eds-row eds-acts" role="group" aria-label="Pannes possibles">${F.map((f, k) => `<button type="button" class="btn eds-fault" data-f="${k}">${f.k === 'link' ? 'Câble ' : ''}${esc(f.n)}</button>`).join('')}</div></div>`;
  const svg = $(el, 'svg'), info = $(el, '.eds-info'); const goal = o.need ? () => `${Math.min(tried.size, o.need)} panne${tried.size > 1 ? 's' : ''} essayée${tried.size > 1 ? 's' : ''} sur ${o.need}` : () => S.length ? `Points uniques de défaillance trouvés : ${found.size} sur ${S.length}` : '';
  const draw = () => {
    const show = (M, txt) => { E.drawTopo(svg, lab, M, null, G.ROUTER_SVG, esc); info.innerHTML = txt; };
    if (cur == null) show(L, `<b>Tout fonctionne.</b> Clique un équipement sur le schéma, ou choisis un élément dans la liste, pour le débrancher. ${goal()}`);
    else { const f = F[cur]; X.what(L, f.f, M => { const res = o.flows.map(([a, b, t]) => { const r = X.flow(M, a, b); return `<li class="${r.ok ? 'eds-yes' : 'eds-no'}"><b>${esc(t || a + ' → ' + b)}</b> : ${r.ok ? 'passe par ' + esc([...new Set(r.path)].join(' → ')) : 'coupé'}</li>`; }); show(M, `<p>Hors service : <b>${esc(f.n)}</b></p><ul>${res.join('')}</ul><p>${goal()}</p>`); }); }
    el.querySelectorAll('[data-f]').forEach(b => { const k = +b.dataset.f; b.classList.toggle('eds-on', k === cur); b.setAttribute('aria-pressed', k === cur); b.classList.toggle('eds-spof', found.has(k)); });
  };
  const hit = k => { cur = cur === k ? null : k; if (cur != null) { tried.add(k); if (S.includes(F[k])) found.add(k); } const done = o.need ? tried.size >= o.need : found.size === S.length; if (done && !won) { won = true; solve(); } draw(); if (won) info.insertAdjacentHTML('beforeend', `<p><b>Exercice réussi.</b> ${o.win || ''}</p>`); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { hit(+b.dataset.f); return; } const n = e.target.closest('[data-n]'); if (n) { const k = F.findIndex(f => f.k === 'ch' && f.c === n.dataset.n); if (k >= 0) hit(k); } }); draw(); el.eds = { hit, S: () => S.map(f => F.indexOf(f)), F };
};

// ================================================================ 4. combien de câbles, avec ou sans cœur ?
W.edsLiens = (el, o = {}, solve = () => {}) => {
  let b = 2, won = false, seenLow = false, seenHigh = false; const mesh = n => 2 * n * (n - 1) + n, core = n => 4 * n + n + 1;
  el.innerHTML = `<div class="eds-g"><label class="eds-sl"><span>Blocs de distribution</span><input type="range" min="1" max="8" value="2" aria-label="Nombre de blocs de distribution"><output></output></label><div class="eds-topo"><svg viewBox="0 0 760 250" role="img" aria-label="Câblage entre les blocs, sans cœur à gauche, avec cœur à droite"></svg></div><div class="eds-cards"><div class="eds-card"><b>Sans cœur : maillage complet</b><em class="m"></em><span>Chaque commutateur de distribution rejoint ceux de tous les autres blocs.</span></div><div class="eds-card"><b>Avec un cœur de deux châssis</b><em class="c"></em><span>Chaque commutateur de distribution rejoint les deux cœurs, rien d'autre.</span></div></div><div class="eds-info" aria-live="polite"></div></div>`;
  const inp = $(el, 'input'), svg = $(el, 'svg');
  const pts = (cx, n) => Array.from({ length: n }, (_, k) => { const a = -1.25 + k * 2 * Math.PI / n; return [[cx + Math.cos(a) * 118 - 11, 122 + Math.sin(a) * 92], [cx + Math.cos(a) * 118 + 11, 122 + Math.sin(a) * 92]]; });
  const draw = () => {
    b = +inp.value; $(el, 'output').textContent = b; const m = mesh(b), c = core(b); $(el, '.m').textContent = m + ' liens'; $(el, '.c').textContent = c + ' liens'; let s = ''; const L1 = (p, q) => { s += `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" class="eds-wire"/>`; }, dot = (p, k) => { s += `<rect x="${(p[0] - 8).toFixed(1)}" y="${(p[1] - 6).toFixed(1)}" width="16" height="12" rx="3" class="eds-dot ${k || ''}"/>`; };
    const A = pts(190, b), B = pts(570, b), C = [[552, 122], [588, 122]]; A.forEach((x, i) => { L1(x[0], x[1]); A.slice(i + 1).forEach(y => x.forEach(p => y.forEach(q => L1(p, q)))); }); B.forEach(x => { L1(x[0], x[1]); x.forEach(p => C.forEach(q => L1(p, q))); }); L1(C[0], C[1]); A.flat().forEach(p => dot(p)); B.flat().forEach(p => dot(p)); C.forEach(p => dot(p, 'core')); svg.innerHTML = s;
    if (m <= c) seenLow = true; if (m > c) seenHigh = true; const T = [3, 4].includes(b); $(el, '.eds-info').innerHTML = m <= c ? `<b>Le cœur ne fait gagner aucun câble ici.</b> ${b === 1 ? 'Un seul bloc : la distribution joue aussi le rôle de cœur. C\'est le 2-tier.' : 'Il apporte autre chose : un point de passage stable, et de la place pour grandir.'}` : `<b>Le maillage explose.</b> ${m} liens contre ${c}. Ajouter un bloc de plus coûterait ${mesh(b + 1) - m} liens sans cœur, ${core(b + 1) - c} avec.`;
    if (seenLow && seenHigh && T && !won) { won = true; solve(); } if (won) $(el, '.eds-info').insertAdjacentHTML('beforeend', '<p><b>Vu :</b> la bascule se fait entre 3 et 4 blocs. Sans cœur, le nombre de liens croît comme le carré du nombre de blocs ; avec un cœur, il croît en ligne droite.</p>');
  };
  inp.addEventListener('input', draw); draw(); el.eds = { set: v => { inp.value = v; draw(); } };
};

// ================================================================ 5. sursouscription
/* opts.rounds = [{ p, ports, sp, ups, upSp, max }] : régler le nombre de liens montants pour rester sous le ratio visé, sans gaspiller */
W.edsSurs = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, n = 1, won = false; const speed = s => s >= 1 ? s + ' Gbit/s' : s * 1000 + ' Mbit/s';
  const need = r => Math.ceil(r.ports * r.sp / r.max / r.upSp);
  el.innerHTML = '<div class="eds-g"><p class="q"></p><label class="eds-sl"><span></span><input type="range" min="1" max="8" value="1"><output></output></label><div class="eds-bar"><i></i><span></span></div><div class="eds-row"><button type="button" class="btn go">Valider ce nombre de liens</button><span class="eds-steps"></span></div><div class="eds-info" aria-live="polite"></div></div>';
  const inp = $(el, 'input'), draw = () => { const r = R[k]; n = +inp.value; const down = r.ports * r.sp, up = n * r.upSp, q = down / up; $(el, '.q').innerHTML = r.p; $(el, '.eds-sl span').textContent = `Liens montants de ${speed(r.upSp)}`; inp.setAttribute('aria-label', 'Nombre de liens montants'); $(el, 'output').textContent = n; $(el, '.eds-bar i').style.width = Math.min(100, q / (r.max * 2) * 100) + '%'; $(el, '.eds-bar').classList.toggle('over', q > r.max); $(el, '.eds-bar span').textContent = `${down.toLocaleString('fr-FR')} Gbit/s ÷ ${up} Gbit/s = ${q.toFixed(1).replace('.', ',')}:1   (visé : ${r.max}:1 au plus)`; $(el, '.eds-steps').textContent = won ? 'Terminé' : `Cas ${k + 1} sur ${R.length}`; };
  inp.addEventListener('input', draw); $(el, '.go').addEventListener('click', () => { if (won) return; const r = R[k], w = Math.max(r.min || 1, need(r)), I = $(el, '.eds-info'); if (n < need(r)) { I.innerHTML = '<b>Trop juste.</b> Le ratio dépasse l\'objectif : ajoute des liens.'; return; } if (n < w) { I.innerHTML = '<b>Le ratio est bon, la redondance non.</b> Avec un seul lien, une coupure isole tout l\'étage.'; return; } if (n > w) { I.innerHTML = '<b>Ça marche, mais tu paies trop.</b> Retire des liens tant que l\'objectif tient.'; return; } I.innerHTML = `<b>Juste.</b> ${r.w}`; if (k === R.length - 1) { won = true; $(el, '.go').disabled = true; solve(); } else { k++; inp.value = 1; } draw(); }); draw(); el.eds = { need: () => Math.max(R[k].min || 1, need(R[k])), set: v => { inp.value = v; draw(); }, go: () => $(el, '.go').click() };
};

// ================================================================ 6. que reste-t-il après une bascule ?
/* Quatre interrupteurs, cinq états. Chaque défi donne une exigence ; il faut la combinaison la plus simple qui la remplit. */
const LAYERS = [['Matériel : second superviseur', c => c.two], ['Configuration courante, même non enregistrée', c => c.two && c.mode === 'sso'], ['Couche 2 : ports, VLAN, spanning tree, agrégats', c => c.two && c.mode === 'sso'], ['Table de transmission (CEF) : les paquets continuent', c => c.two && c.mode === 'sso'], ['Voisinages OSPF, vus par les voisins', c => c.two && c.mode === 'sso' && c.nsf && c.help]];
const outage = c => !c.two ? ['Arrêt jusqu\'au remplacement ou au redémarrage du superviseur', 100] : c.mode === 'rpr' ? ['Plusieurs minutes : le secours finit de démarrer', 62] : !(c.nsf && c.help) ? ['Couche 2 intacte ; le trafic routé hésite, le temps de refaire les voisinages', 26] : ['Bien moins d\'une seconde de perte', 4];
W.edsBascule = (el, o = {}, solve = () => {}) => {
  const c = { two: false, mode: 'rpr', nsf: false, help: false }, G2 = o.goals; let k = 0, won = false; const cost = z => (z.two ? 4 : 0) + (z.mode === 'sso' ? 2 : 0) + (z.nsf ? 1 : 0) + (z.help ? 1 : 0);
  const best = g => { let b = null; for (const two of [false, true]) for (const mode of ['rpr', 'sso']) for (const nsf of [false, true]) for (const help of [false, true]) { const z = { two, mode, nsf, help }; if (g.ok(LAYERS.map(l => l[1](z))) && (b == null || cost(z) < b)) b = cost(z); } return b; };
  el.innerHTML = '<div class="eds-g"><p class="q"></p><div class="eds-row" role="group" aria-label="Réglages du châssis"></div><ul class="eds-lay"></ul><div class="eds-bar"><i></i><span></span></div><div class="eds-row"><button type="button" class="btn go">Débrancher le superviseur actif</button><span class="eds-steps"></span></div><div class="eds-info" aria-live="polite"></div></div>';
  const T = [['two', 'Deux superviseurs'], ['mode', 'Mode SSO (sinon RPR)'], ['nsf', 'NSF dans OSPF'], ['help', 'Voisins helpers']]; let fired = false;
  $(el, '.eds-row').innerHTML = T.map(([id, t]) => `<button type="button" class="btn eds-tog" data-t="${id}">${t}</button>`).join('');
  const draw = () => { $(el, '.q').innerHTML = won ? '<b>Les trois exigences sont tenues.</b>' : G2[k].p; $(el, '.eds-steps').textContent = won ? 'Terminé' : `Exigence ${k + 1} sur ${G2.length}`; el.querySelectorAll('[data-t]').forEach(b => { const v = b.dataset.t === 'mode' ? c.mode === 'sso' : c[b.dataset.t]; b.classList.toggle('eds-on2', v); b.setAttribute('aria-pressed', v); }); const V = LAYERS.map(l => l[1](c)), u = outage(c); $(el, '.eds-lay').innerHTML = LAYERS.map((l, i) => `<li class="${!fired ? '' : V[i] ? 'eds-yes' : 'eds-no'}">${l[0]}${fired ? ` : <b>${V[i] ? 'préservé' : 'perdu'}</b>` : ''}</li>`).join(''); $(el, '.eds-bar i').style.width = (fired ? u[1] : 0) + '%'; $(el, '.eds-bar span').textContent = fired ? u[0] : 'Coupure : pas encore mesurée'; };
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) { const id = t.dataset.t; if (id === 'mode') c.mode = c.mode === 'sso' ? 'rpr' : 'sso'; else c[id] = !c[id]; fired = false; $(el, '.eds-info').innerHTML = ''; draw(); return; } if (!e.target.closest('.go') || won) return; fired = true; const g = G2[k], V = LAYERS.map(l => l[1](c)), I = $(el, '.eds-info'); if (!g.ok(V)) I.innerHTML = '<b>Exigence non tenue.</b> Regarde la première ligne perdue : c\'est elle qu\'il faut traiter.'; else if (cost(c) > best(g)) I.innerHTML = '<b>Exigence tenue, mais un réglage est de trop.</b> Cherche la combinaison la plus simple.'; else { I.innerHTML = `<b>Tenu.</b> ${g.w}`; draw(); if (k === G2.length - 1) { won = true; solve(); } else k++; } const lay = $(el, '.eds-lay').innerHTML; draw(); if (lay) $(el, '.eds-steps').textContent = won ? 'Terminé' : `Exigence ${k + 1} sur ${G2.length}`; }); draw();
};

// ================================================================ 7. chronologie d'une bascule FHRP
/* Trois curseurs (intervalle, tolérance, délai de préemption) : la coupure à la panne et au retour est calculée. Le routage du châssis
   qui revient demande ROUT secondes ; s'il préempte avant, il attire un trafic qu'il ne sait pas router. */
const ROUT = 45;
W.edsChrono = (el, o = {}, solve = () => {}) => {
  let won = false; const v = { h: 3, m: 3.33, d: 0 }, S = [['h', 'Intervalle des Hello (s)', 0.25, 5, 0.25], ['m', 'Hello manqués tolérés', 1, 5, 1], ['d', 'Délai de préemption (s)', 0, 90, 5]]; v.m = 3;
  el.innerHTML = `<div class="eds-g"><p>${o.p || 'Objectif : une panne invisible au-delà de <b>3 secondes</b>, un retour <b>sans coupure</b>, et pas de fausse alerte (au moins <b>3</b> Hello tolérés, un intervalle d\'au moins <b>0,5 s</b>).'}</p>${S.map(([k, t, a, b, s]) => `<label class="eds-sl"><span>${t}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${v[k]}" aria-label="${t}"><output></output></label>`).join('')}<div class="eds-chr"><b>La panne</b><div class="eds-bar a"><i></i><span></span></div><b>Le retour</b><div class="eds-bar b"><i></i><span></span></div></div><div class="eds-info" aria-live="polite"></div></div>`;
  const n1 = x => String(Math.round(x * 100) / 100).replace('.', ',');
  const draw = () => {
    el.querySelectorAll('[data-k]').forEach(i => { v[i.dataset.k] = +i.value; i.nextElementSibling.textContent = n1(+i.value); }); const hold = v.h * v.m, back = Math.max(0, ROUT - v.d), A = $(el, '.a'), B = $(el, '.b');
    A.firstChild.style.width = Math.min(100, hold / 15 * 100) + '%'; A.lastChild.textContent = `${n1(hold)} s de silence avant que le secours réagisse`; A.classList.toggle('over', hold > 3); B.firstChild.style.width = back / ROUT * 100 + '%'; B.lastChild.textContent = back ? `${back} s de trou noir : actif, mais sans routes` : 'le routage est prêt avant la reprise du rôle'; B.classList.toggle('over', back > 0);
    const why = v.m < 3 ? 'Moins de trois Hello tolérés : une simple rafale de trafic provoquera une bascule inutile.' : v.h < 0.5 ? 'Un intervalle aussi court charge le processeur de chaque groupe, et l\'objectif se tient sans cela.' : hold > 3 ? 'La panne reste visible trop longtemps : réduis l\'intervalle.' : back ? `Au retour, le châssis reprend l'adresse avant d'avoir ses routes. Il lui faut ${ROUT} s dans cet exemple.` : '';
    if (!why && !won) { won = true; solve(); } $(el, '.eds-info').innerHTML = why || '<b>Objectif tenu.</b> Trois réglages, trois risques différents : la lenteur, la fausse alerte, le retour trop pressé. Les valeurs exactes dépendent de ta plateforme ; le raisonnement, non.';
  };
  el.addEventListener('input', draw); draw(); el.eds = { set: (k, x) => { $(el, `[data-k="${k}"]`).value = x; draw(); } };
};

// ================================================================ 8. l'atelier d'architecture
/* Une fiche de besoin, quatre décisions. Chaque décision est jugée par une règle énoncée dans les leçons, jamais par une réponse apprise. */
const DEC = [['forme', 'Forme du réseau', ['2-tier', '3-tier', 'Leaf-spine']], ['acces', 'Liens entre accès et étage supérieur', ['Couche 2, STP et FHRP', 'Agrégat vers une paire logique', 'Routés']], ['ext', 'Réseaux étendus', ['Aucun overlay', 'Overlay (fabric)']], ['coeur', 'Équipements du centre', ['Un châssis, deux superviseurs', 'Deux équipements indépendants', 'Une paire logique']]];
W.edsAtelier = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, won = false, pick = {};
  el.innerHTML = '<div class="eds-g"><div class="eds-info q"></div><div class="eds-dec"></div><div class="eds-row"><button type="button" class="btn go">Présenter à Karim</button><span class="eds-steps"></span></div><div class="eds-info r" aria-live="polite" hidden></div></div>';
  const draw = () => { $(el, '.q').innerHTML = `<p><b>${esc(R[k].t)}</b></p><p>${R[k].p}</p>`; $(el, '.eds-dec').innerHTML = DEC.map(([id, t, op]) => `<fieldset class="eds-fs"><legend>${t}</legend>${op.map((x, i) => `<button type="button" class="btn eds-tog ${pick[id] === i ? 'eds-on2' : ''}" aria-pressed="${pick[id] === i}" data-d="${id}" data-i="${i}">${x}</button>`).join('')}</fieldset>`).join(''); $(el, '.eds-steps').textContent = won ? 'Terminé' : `Dossier ${k + 1} sur ${R.length}`; };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (b && !won) { pick[b.dataset.d] = +b.dataset.i; $(el, '.r').hidden = true; draw(); el.querySelector(`[data-d="${b.dataset.d}"][data-i="${b.dataset.i}"]`).focus({ preventScroll: true }); return; } if (!e.target.closest('.go') || won) return; const I = $(el, '.r'); I.hidden = false;
    if (DEC.some(([id]) => pick[id] == null)) { I.innerHTML = '<b>Dossier incomplet.</b> Karim attend quatre décisions.'; return; } const ko = DEC.filter(([id]) => !R[k].ok[id].includes(pick[id])); if (ko.length) { I.innerHTML = `<b>Karim n'est pas convaincu.</b><ul>${ko.map(([id, t]) => `<li class="eds-no"><b>${t}</b> : ${R[k].why[id]}</li>`).join('')}</ul>`; return; }
    I.innerHTML = `<b>Dossier accepté.</b> ${R[k].w}`; if (k === R.length - 1) { won = true; $(el, '.go').disabled = true; solve(); } else { k++; pick = {}; } draw();
  }); draw(); el.eds = { set: (id, i) => $(el, `[data-d="${id}"][data-i="${i}"]`).click(), go: () => $(el, '.go').click(), ok: () => R[k].ok };
};

// ================================================================ 9. chiffrer le trajet : série et parallèle
/* opts = { links: [{ id, t, a, eur }], target, budget } : doubler des maillons pour tenir la cible, et découvrir la cause commune */
W.edsDispo = (el, o = {}, solve = () => {}) => {
  const dbl = {}; let won = false; const pc = x => (x * 100).toFixed(3).replace('.', ',') + ' %', dur = a => { const m = (1 - a) * 525960; return m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}` : `${Math.round(m)} min`; };
  el.innerHTML = '<div class="eds-g"><div class="eds-cards"></div><div class="eds-bar"><i></i><span></span></div><div class="eds-info" aria-live="polite"></div></div>'; const av = l => dbl[l.id] ? 1 - (1 - l.a) ** 2 : l.a;
  const draw = () => {
    const T = o.links.reduce((p, l) => p * av(l), 1), E2 = o.links.reduce((p, l) => p + (dbl[l.id] ? l.eur : 0), 0), over = E2 > o.budget; $(el, '.eds-cards').innerHTML = o.links.map(l => `<div class="eds-card"><b>${esc(l.t)}</b><em>${pc(av(l))}</em><span>${dur(av(l))} d'arrêt par an</span><button type="button" class="btn eds-tog ${dbl[l.id] ? 'eds-on2' : ''}" aria-pressed="${!!dbl[l.id]}" data-l="${l.id}">${dbl[l.id] ? 'Doublé' : 'Doubler'} (${l.eur} k€)</button></div>`).join('');
    $(el, '.eds-bar i').style.width = Math.max(2, Math.min(100, (1 - T) / (1 - o.links.reduce((p, l) => p * l.a, 1)) * 100)) + '%'; $(el, '.eds-bar span').textContent = `Trajet complet : ${pc(T)}, soit ${dur(T)} d'arrêt par an`; $(el, '.eds-bar').classList.toggle('over', T < o.target); const ok = T >= o.target && !over; if (ok && !won) { won = true; solve(); }
    $(el, '.eds-info').innerHTML = `<p>Cible : ${pc(o.target)} (${dur(o.target)}). Dépense : <b>${E2} k€</b> sur ${o.budget}.</p>` + (won ? `<p><b>Cible tenue.</b> ${o.win || ''}</p>` : over ? '<p><b>Hors budget.</b> Un des maillons doublés rapporte peu.</p>' : '<p>Le trajet n\'est jamais plus disponible que son maillon le plus faible.</p>');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; dbl[b.dataset.l] = !dbl[b.dataset.l]; draw(); el.querySelector(`[data-l="${b.dataset.l}"]`).focus({ preventScroll: true }); }); draw(); el.eds = { set: id => el.querySelector(`[data-l="${id}"]`).click() };
};
})(typeof window !== 'undefined' ? window : globalThis);

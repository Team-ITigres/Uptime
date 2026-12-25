/* Uptime — cours CCIE « Exploiter et prouver : journaux, sondes et captures » : mini-jeux. Terminal guidé, bancs des accès,
   des votes, du cache NetFlow et du tampon de capture utilisent le vrai simulateur du cours (G.COPS) : les réponses sont
   calculées, jamais recopiées, et se comparent par index, jamais par libellé affiché. */
(function (G) {
'use strict';
const X = G.COPS, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES, C = X.K, LABS = X.LABS;
const $ = (r, s) => r.querySelector(s);

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {}, ports = l => l.map(p => C.ACC(...p)).join('\n');
// siège et stade par l'opérateur A, deux familles ; o.sw, o.rt, o.op, o.st : configuration ajoutée ; o.mg, o.mgt : lignes d'accès
NET.wan = (o = {}) => ({ devs: ['sw-coeur01', 'rt-siege01', 'op-a', 'rt-stade01'], age: o.age, run: o.run, past: o.past, now: o.now, hosts: { 'pc-thomas': C.H.thomas, mon01: C.H.mon, 'adm-ql01': C.H.adm, 'srv-stade01': C.H.stade }, links: [['pc-thomas', 'sw-coeur01:Gi1/0/1'], ['mon01', 'sw-coeur01:Gi1/0/2'], ['adm-ql01', 'sw-coeur01:Gi1/0/3'], C.LK.cr, ...C.LK.a, C.LK.lan], traffic: o.traffic || C.T443('pc-thomas', 'srv-stade01'),
  cfg: { 'sw-coeur01': C.COEUR(ports([[1, 10, 'pc-thomas'], [2, 20, 'mon01'], [3, 99, 'adm-ql01']]), o.sw), 'op-a': C.OP(1, 'a', o.op), 'rt-siege01': C.SIEGE(`${o.rs || C.RS}\n${o.rt || ''}`, o.mg ? C.MG(o.mg) : undefined), 'rt-stade01': C.STADE(`${o.st0 || C.RT}\n${o.st || ''}`, o.mgt ? C.MG(o.mgt) : undefined) } });
// le même avec l'opérateur B
NET.dual = (o = {}) => { const n = NET.wan(o); n.devs.push('op-b'); n.links.push(...C.LK.b); n.cfg['op-b'] = C.OP(2, 'b'); n.cfg['rt-siege01'] += '\n' + C.WB.s + '\n' + (o.b || ''); n.cfg['rt-stade01'] += '\n' + C.WB.t + '\nip sla responder\n' + (o.bt || ''); return n; };
// une mission, vue depuis une leçon
NET.lab = n => LABS[n - 1].net;
NET.span = (cf = '') => ({ devs: ['sw-coeur01'], hosts: { 'pc-thomas': C.H.thomas, web01: C.H.web, mon01: C.H.mon, ids01: C.H.ids }, links: [['pc-thomas', 'sw-coeur01:Gi1/0/1'], ['mon01', 'sw-coeur01:Gi1/0/2'], ['web01', 'sw-coeur01:Gi1/0/4'], ['ids01', 'sw-coeur01:Gi1/0/7'], ['ids01:eth1', 'sw-coeur01:Gi1/0/8']],
  traffic: [...C.T443('pc-thomas', 'web01'), { from: 'web01', to: 'mon01', pr: 'udp', dp: 514, pps: 10, len: 200 }], cfg: { 'sw-coeur01': C.COEUR(ports([[1, 10, 'pc-thomas'], [2, 20, 'mon01'], [4, 20, 'web01'], [7, 20, 'ids01, administration']]), cf) } });
const mk = (net, view) => E.createLab({ id: 'cciops-jeu', view: view || '', net });
// sortie réelle d'une commande sur un réseau miniature ; pre = commandes jouées avant
X.sortie = (net, dev, cmd, pre) => { const L = mk(net), S = E.session(L, dev); if (S.kind === 'ios') E.exec(S, 'enable'); (pre || []).forEach(c => E.exec(S, c)); const r = E.exec(S, cmd).out || ''; return (r + '\n' + L.R[dev].out.splice(0).join('\n')).replace(/^\n+|\n+$/g, ''); };
const goalLine = (el, o, k, end) => { $(el, '.cops-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : `<b>${end}</b> Continue à essayer, ou passe à la suite.`; };
// défi suivant quand son prédicat devient vrai ; solve() au dernier
const stepper = (el, o, solve, end) => { let k = 0; const f = v => { if (k < o.goals.length && o.goals[k].c(v)) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); } goalLine(el, o, k, end); }; f.draw = () => goalLine(el, o, k, end); return f; };
const sel = (n, l, t, v = 0) => `<label class="cops-pick"><span>${t}</span><select data-n="${n}">${l.map((x, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>`;

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.copsIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false, at = [-1, 0];
  // une étape peut demander plusieurs commandes : l'aide les donne l'une après l'autre
  const next = s => { const l = s.sol.split('\n'); if (at[0] !== k) at = [k, 0]; return l[at[1]++ % l.length]; };
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (o.priv !== false && X.isDev(L.D[n])) E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="cops-g"><div class="cops-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="cops-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="cops-term"><pre class="cops-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="cops-line"><span class="cops-pr"></span><input type="text" class="cops-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="cops-row"><button type="button" class="btn ghost cops-hint">Montre-moi la commande</button><span class="cops-steps"></span></div></div>`;
  const scr = $(el, '.cops-scr'), inp = $(el, '.cops-in'), pr = $(el, '.cops-pr'), task = $(el, '.cops-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S); inp.type = t.secret ? 'password' : 'text'; el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.cops-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.cops-hint').hidden = done;
    task.innerHTML = done ? `<b>Bravo.</b> ${o.end || 'Tu peux continuer à explorer ce terminal, ou passer à la suite.'}` : `${o.steps[k].dev && devs.length > 1 ? `<b>${o.steps[k].dev}</b> · ` : ''}${o.steps[k].t}`;
  };
  const run = cmd => {
    const t = T[cur], p = t.ask || E.prompt(t.S); t.buf += p + (t.secret ? '' : cmd) + '\n'; if (cmd.trim() && !t.secret) t.h.push(cmd); t.p = -1; const r = E.exec(t.S, cmd) || {}; t.ask = r.ask || null; t.secret = !!(r.ask && r.secret); if (r.clear) t.buf = ''; if (r.out) t.buf += r.out.replace(/\n+$/, '') + '\n';
    const a = (L.R[cur] && L.R[cur].out.splice(0)) || []; if (a.length) t.buf += a.join('\n') + '\n'; for (const n of devs) if (n !== cur && L.R[n]) L.R[n].out.length = 0;
    const last = { dev: cur, cmd: cmd.trim(), out: r.out || '', ok: !/^% |^%[A-Z][a-z]|\^\n/m.test(r.out || '') };
    while (!done && k < o.steps.length) { const s = o.steps[k]; let y = false; try { y = !!s.c(L, E.api, last); } catch (e) { y = false; } if (!y) break; k++; if (k < o.steps.length && o.steps[k].dev && o.steps[k].dev !== cur && devs.includes(o.steps[k].dev)) { cur = o.steps[k].dev; break; } if (o.steps[k] && !o.steps[k].state) break; }
    if (k >= o.steps.length && !done) { done = true; solve(); } draw();
  };
  inp.addEventListener('keydown', e => {
    const t = T[cur]; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; run(v); } else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); const c = E.complete(t.S, inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && t.S.kind === 'ios') { e.preventDefault(); t.buf += (t.ask || E.prompt(t.S)) + inp.value + '?\n' + E.help(t.S, inp.value) + '\n'; draw(); } else if (e.key === 'ArrowUp' && t.h.length) { e.preventDefault(); t.p = t.p < 0 ? t.h.length - 1 : Math.max(0, t.p - 1); inp.value = t.h[t.p]; }
  });
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.cops-hint')) { const s = o.steps[k]; if (s.dev && devs.includes(s.dev)) cur = s.dev; draw(); inp.value = next(s); inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.cops = { run, get k() { return k; }, sol: () => o.steps[k] && next(o.steps[k]), dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.copsLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = i => r.a.test(ls[i]); // plusieurs lignes peuvent convenir
  b.innerHTML = `<div class="cops-g"><p>${r.p}</p><div class="cops-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="cops-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="cops-ln" data-i="${i}">${esc(x)}</button>` : '<div class="cops-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (good(+x.dataset.i)) x.classList.add('cops-good'); }); if (!good(i)) t.classList.add('cops-picked'); done(good(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. banc des barrières : qui passe, par quel service, dans quelle famille ?
const BAR = [['a4', 'access-class SRC in', 'lignes VTY, IPv4'], ['a6', 'ipv6 access-class SRC6 in', 'lignes VTY, IPv6'], ['n4', 'netconf-yang ssh ipv4 access-list name SRC', 'NETCONF, IPv4'], ['n6', 'netconf-yang ssh ipv6 access-list name SRC6', 'NETCONF, IPv6'], ['i4', 'interface : ip access-group WAN in', 'le trafic IPv4 qui entre par Gi0/0/1']];
W.copsBarriere = (el, o = {}, solve = () => {}) => {
  const st = {}, H2 = [['adm-ql01', 'adm-ql01'], ['pc-thomas', 'pc-thomas']], IP = [['10.10.255.1', 'IPv4'], [C.V('ff', 1), 'IPv6']];
  el.innerHTML = `<div class="cops-g"><p class="cops-task" aria-live="polite"></p><div class="cops-row" role="group" aria-label="Barrières">${BAR.map((b, i) => `<button type="button" class="btn ghost cops-key" data-i="${i}" aria-pressed="false">${b[1]}<small>${b[2]}</small></button>`).join('')}</div><div class="cops-scrx"><table class="cops-tab"></table></div><p class="cops-info">SRC et SRC6 n'autorisent que le réseau d'administration, celui d'adm-ql01.</p><div class="gfb" aria-live="polite"></div></div>`;
  const go = stepper(el, o, solve, 'Barrières maîtrisées.');
  const draw = () => {
    const L = mk(NET.wan({ mg: `ip access-list standard SRC\n permit 10.10.99.0 0.0.0.255\nipv6 access-list SRC6\n permit ipv6 2001:db8:10:99::/64 any\nip access-list extended WAN\n permit ip 10.10.99.0 0.0.0.255 any\n permit tcp any any eq 443\nline vty 0 15\n login local\n transport input ssh\n${st.a4 ? 'access-class SRC in\n' : ''}${st.a6 ? 'ipv6 access-class SRC6 in\n' : ''}netconf-yang\n${st.n4 ? 'netconf-yang ssh ipv4 access-list name SRC\n' : ''}${st.n6 ? 'netconf-yang ssh ipv6 access-list name SRC6\n' : ''}`, rt: st.i4 ? 'interface Gi0/0/1\n ip access-group WAN in' : '' })), R = {};
    for (const [h] of H2) for (const [ip, f] of IP) for (const s of ['ssh', 'netconf']) R[`${h}|${f}|${s}`] = E.api.login(L, h, ip, s, 'quentin', C.PW.quentin).ok;
    $(el, '.cops-tab').innerHTML = `<thead><tr><th>Depuis</th>${['ssh', 'netconf'].flatMap(s => IP.map(([, f]) => `<th>${s === 'ssh' ? 'SSH' : 'NETCONF'} ${f}</th>`)).join('')}</tr></thead><tbody>${H2.map(([h]) => `<tr><td>${h}</td>${['ssh', 'netconf'].flatMap(s => IP.map(([, f]) => { const y = R[`${h}|${f}|${s}`]; return `<td class="${y ? 'cops-yes' : 'cops-non'}">${y ? 'entre' : 'refusé'}</td>`; })).join('')}</tr>`).join('')}</tbody>`;
    el.querySelectorAll('[data-i]').forEach(b => { const y = !!st[BAR[b.dataset.i][0]]; b.classList.toggle('cops-on', y); b.setAttribute('aria-pressed', y); }); return { R, st };
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const k = BAR[b.dataset.i][0]; st[k] = !st[k]; go(draw()); }); draw(); go.draw();
};

// ================================================================ 4. banc des votes : poids, seuils, et les huit situations
W.copsPoids = (el, o = {}, solve = () => {}) => {
  const P = o.probes || ['ICMP', 'TCP', 'UDP'], v = { w: [10, 10, 10], up: 30, dn: 20 }, want = o.want, combos = [7, 6, 5, 3, 4, 2, 1, 0].map(m => [m >> 2 & 1, m >> 1 & 1, m & 1]);
  const L = mk(NET.wan({ rt: [1, 2, 3].map(n => `interface Loopback${n}\ntrack ${n} interface Loopback${n} line-protocol`).join('\n') })), d = L.D['rt-siege01'];
  const rg = (k, t, x) => `<label class="cops-sl"><span>${t}</span><input type="range" min="0" max="60" step="5" value="${x}" data-k="${k}"><output>${x}</output></label>`;
  el.innerHTML = `<div class="cops-g"><p class="cops-task" aria-live="polite"></p>${P.map((p, i) => rg('w' + i, `poids ${p}`, 10)).join('')}${rg('up', 'threshold … up', 30)}${rg('dn', 'threshold … down', 20)}<pre class="cops-cfg"></pre><div class="cops-scrx"><table class="cops-tab"></table></div><div class="gfb" aria-live="polite"></div></div>`;
  const go = stepper(el, o, solve, 'Le vote est juste.');
  const verdict = (c, was) => { d.trk[100] = { k: 'list', op: 'wgt', obj: c.map((_, i) => ({ n: i + 1, w: Math.max(1, v.w[i]) })), up: v.up, dn: v.dn }; c.forEach((x, i) => { d.ifs['Lo' + (i + 1)].shut = !x; }); delete L.st.trk['rt-siege01|100']; if (was) { d.ifs.Lo1.shut = d.ifs.Lo2.shut = d.ifs.Lo3.shut = false; X.compute(L); c.forEach((x, i) => { d.ifs['Lo' + (i + 1)].shut = !x; }); } X.compute(L); return L.st.trk['rt-siege01|100'].u; };
  const draw = () => {
    const bad = v.dn >= v.up, rows = combos.map(c => { const s = c.reduce((a, x, i) => a + x * v.w[i], 0), u = !bad && verdict(c, true), w = want(c); return { c, s, u, ok: !bad && u === w, mid: !bad && s > v.dn && s < v.up, w }; }); el.querySelectorAll('output').forEach(x => { x.textContent = x.previousElementSibling.value; });
    $(el, '.cops-cfg').textContent = `track 100 list threshold weight\n${P.map((p, i) => ` object ${11 + i} weight ${v.w[i]}`).join('\n')}\n threshold weight up ${v.up} down ${v.dn}${bad ? '\n% Down threshold must be lower than up threshold' : ''}`;
    $(el, '.cops-tab').innerHTML = `<thead><tr>${P.map(p => `<th>${p}</th>`).join('')}<th>somme</th><th>objet 100</th><th>voulu</th></tr></thead><tbody>${rows.map(r => `<tr>${r.c.map(x => `<td>${x ? 'répond' : '-'}</td>`).join('')}<td>${r.s}</td><td class="${r.ok ? 'cops-yes' : 'cops-ko'}">${bad ? '?' : r.u ? 'Up' : 'Down'}${r.mid ? ' (garde son état)' : ''}</td><td>${r.w ? 'Up' : 'Down'}</td></tr>`).join('')}</tbody>`; return { rows, v, bad, good: rows.every(r => r.ok) && !bad, mid: rows.some(r => r.mid) };
  };
  el.addEventListener('input', e => { const s = e.target.closest('[data-k]'); if (!s) return; const k = s.dataset.k; if (k[0] === 'w') v.w[+k[1]] = +s.value; else v[k] = +s.value; draw(); }); el.addEventListener('change', () => go(draw())); draw(); go.draw();
};

// ================================================================ 5. atelier NetFlow : les clés décident de la taille du cache
const KEYS = [['SRC', 'adresse source', v => `ipv${v} source address`], ['DST', 'adresse destination', v => `ipv${v} destination address`], ['PR', 'protocole', v => `ipv${v} protocol`], ['SP', 'port source', () => 'transport source-port'], ['DP', 'port destination', () => 'transport destination-port'], ['IN', 'interface d\'entrée', () => 'interface input']], WHERE = [[['Gi0/0/1 input'], 'entrée de Gi0/0/1 seulement'], [['Gi0/0/1 input', 'Gi0/0/0 input'], 'entrée des deux interfaces'], [['Gi0/0/1 input', 'Gi0/0/0 input', 'Gi0/0/1 output', 'Gi0/0/0 output'], 'entrée et sortie partout']], FAMS = [[[4], 'IPv4 seulement'], [[4, 6], 'IPv4 et IPv6']];
W.copsCles = (el, o = {}, solve = () => {}) => {
  const st = { k: new Set(['SRC', 'DST', 'PR', 'SP', 'DP', 'IN']), p: 2, f: 0 }, tr = LABS[4].net.traffic.filter(t => t.to === 'srv-stade01').map(t => t.from === 'pc-compta01' ? Object.assign({}, t, { from: 'adm-ql01' }) : t);
  el.innerHTML = `<div class="cops-g"><p class="cops-task" aria-live="polite"></p><div class="cops-row" role="group" aria-label="Champs clés">${KEYS.map(([, t], i) => `<button type="button" class="btn ghost cops-key" data-i="${i}">${t}</button>`).join('')}</div><div class="cops-picks">${sel('p', WHERE, 'Points de mesure', 2)}${sel('f', FAMS, 'Familles')}</div><p class="cops-info" aria-live="polite"></p><div class="cops-scrx"><table class="cops-tab"></table></div><div class="gfb" aria-live="polite"></div></div>`; const go = stepper(el, o, solve, 'Cache maîtrisé.');
  const draw = () => {
    const F = FAMS[st.f][0], cfg = F.map(v => `flow record R${v}\n${KEYS.filter(k => st.k.has(k[0])).map(k => ' match ' + k[2](v)).join('\n')}\n collect counter bytes long\n collect counter packets long\nflow monitor M${v}\n record R${v}\n${WHERE[st.p][0].map(w => { const [i, dir] = w.split(' '); return `interface ${i}\n ${v === 6 ? 'ipv6' : 'ip'} flow monitor M${v} ${dir}`; }).join('\n')}`).join('\n');
    const L = st.k.size ? mk(NET.wan({ traffic: tr, rt: cfg, age: 3700 })) : null, d = L && L.D['rt-siege01'], N = L ? F.map(v => X.cacheOf(L, d, 'M' + v).length) : [0], cross = L ? L.c.tr.filter(t => t.w.l3.some(z => z.d === 'rt-siege01')) : [], per = v => { const l = cross.filter(t => X.is6(t.w.p.d) === (v === 6)).map(t => { const z = t.w.l3.find(x => x.d === 'rt-siege01'); return F.includes(v) ? WHERE[st.p][0].filter(w => { const [i, q] = w.split(' '); return (q === 'input' ? z.in : z.out) === i; }).length : 0; }); return [Math.min(...l), Math.max(...l)]; }, c4 = L ? per(4) : [0, 0], c6 = L ? per(6) : [0, 0], n = N.reduce((a, b) => a + b, 0), tx = c => c[0] === c[1] ? (c[0] === 1 ? 'une fois' : c[0] ? c[0] + ' fois' : 'jamais') : `${c[0]} à ${c[1]} fois, selon le sens`;
    el.querySelectorAll('[data-i]').forEach(b => { const y = st.k.has(KEYS[b.dataset.i][0]); b.classList.toggle('cops-on', y); b.setAttribute('aria-pressed', y); }); $(el, '.cops-info').innerHTML = L ? `<b>${n} entrée${n > 1 ? 's' : ''}</b> dans le cache.` : 'Sans aucune clé, IOS XE refuse le record.';
    $(el, '.cops-tab').innerHTML = `<thead><tr><th>Famille</th><th>entrées</th><th>chaque paquet est compté</th></tr></thead><tbody>${[4, 6].map((v, i) => `<tr><td>IPv${v}</td><td>${F.includes(v) ? N[F.indexOf(v)] : 0}</td><td class="${(i ? c6 : c4).join() === '1,1' ? 'cops-yes' : 'cops-ko'}">${tx(i ? c6 : c4)}</td></tr>`).join('')}</tbody>`; return { n, c4, c6, k: st.k };
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const k = KEYS[b.dataset.i][0]; if (st.k.has(k)) st.k.delete(k); else st.k.add(k); go(draw()); }); el.addEventListener('change', e => { const s = e.target.closest('[data-n]'); if (!s) return; st[s.dataset.n] = +s.value; go(draw()); }); draw(); go.draw();
};

// ================================================================ 6. banc du tampon : l'incident sera-t-il dans la photo ?
const TF = [['any', 'match any'], ['icmp', 'match ipv4 protocol icmp any any']], TB = [[[1, false], '1 Mo, linéaire'], [[1, true], '1 Mo, circulaire'], [[10, false], '10 Mo, linéaire'], [[10, true], '10 Mo, circulaire']], TS = [[0, 'arrêt juste après l\'incident'], [600, 'arrêt dix minutes après']];
W.copsTampon = (el, o = {}, solve = () => {}) => {
  const st = { f: 0, b: 0, s: 1 }; el.innerHTML = `<div class="cops-g"><p class="cops-task" aria-live="polite"></p><div class="cops-picks">${sel('f', TF, 'Filtre')}${sel('b', TB, 'Tampon')}${sel('s', TS, 'Arrêt', 1)}</div><pre class="cops-cfg"></pre><div class="cops-film" role="img"><i></i><b></b></div><p class="cops-info" aria-live="polite"></p><div class="gfb" aria-live="polite"></div></div>`; const go = stepper(el, o, solve, 'Tampon maîtrisé.');
  const draw = () => {
    const L = mk(NET.wan({ traffic: C.T443('pc-thomas', 'srv-stade01', { pps: 8, back: [16, 1200] }) })), S = E.session(L, 'rt-siege01'), run = c => E.exec(S, c), [z, circ] = TB[st.b][0], cfg = ['monitor capture CAP interface gi0/0/0 both', `monitor capture CAP ${TF[st.f][1]}`, `monitor capture CAP buffer size ${z}${circ ? ' circular' : ''}`]; run('enable'); cfg.forEach(run); run('monitor capture CAP start');
    const t0 = L.t, H = E.session(L, 'pc-thomas'), at = 300; X.spend(L, at); E.exec(H, 'ping -c 6 10.40.0.10'); X.spend(L, TS[st.s][0] || 1); run('monitor capture CAP stop'); const c = L.D['rt-siege01'].cap.CAP, end = L.t - t0, has = c.rec.some(r => r.p.pr === 'icmp' && r.n >= 1), a = c.rec.length ? Math.min(...c.rec.map(r => r.t0)) - t0 : 0, b = c.rec.length ? Math.max(...c.rec.map(r => r.t1)) - t0 : 0, T = X.capTotal(c), pc = x => Math.max(0, Math.min(100, x / end * 100));
    $(el, '.cops-cfg').textContent = cfg.join('\n'); $(el, '.cops-film i').style.cssText = `left:${pc(a)}%;width:${Math.max(0.6, pc(b) - pc(a))}%`; $(el, '.cops-film b').style.left = pc(at) + '%'; $(el, '.cops-film').setAttribute('aria-label', `Le tampon garde de ${Math.round(a)} à ${Math.round(b)} secondes ; incident à ${at} secondes`);
    $(el, '.cops-info').innerHTML = `Le tampon garde <b>${T.n.toLocaleString('fr-FR')} paquets</b>, de ${Math.round(a)} s à ${Math.round(b)} s. L'incident, six pings de Thomas à ${at} s, <b>${has ? 'y est' : 'n\'y est pas'}</b>.${c.full ? ' Tampon plein : la capture s\'est arrêtée toute seule.' : ''}`; return { has, n: T.n, f: TF[st.f][0], z, circ, late: st.s === 1 };
  };
  el.addEventListener('change', e => { const s = e.target.closest('[data-n]'); if (!s) return; st[s.dataset.n] = +s.value; go(draw()); }); draw(); go.draw();
};

// ================================================================ 7. octets d'un paquet : retrouver un champ sans décodeur
/* rounds = [{ p, pkt: { v6, dir }, f: champ, w }] ; champs calculés sur l'en-tête réel produit par la capture */
const FIELD = { 4: { ver: [14, 1], tos: [15, 1], ttl: [22, 1], proto: [23, 1], src: [26, 4], dst: [30, 4], sport: [34, 2], dport: [36, 2], mac: [0, 6], type: [12, 2] }, 6: { ver: [14, 1], ttl: [21, 1], proto: [20, 1], src: [22, 16], dst: [38, 16], sport: [54, 2], dport: [56, 2], mac: [0, 6], type: [12, 2] } };
W.copsHex = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const L = mk(NET.wan({ traffic: C.T443('pc-thomas', 'srv-stade01', { tos: r.tos || 0 }) })), S = E.session(L, 'rt-stade01'); ['enable', 'monitor capture CAP interface gi0/0/0 in', `monitor capture CAP match ipv${r.v6 ? 6 : 4} any any`, 'monitor capture CAP start', 'show clock', 'monitor capture CAP stop'].forEach(c => E.exec(S, c));
  const tx = E.exec(S, 'show monitor capture CAP buffer detailed').out.split('\n'), i0 = tx.findIndex(l => /^\s+0000:/.test(l)), hex = []; for (let i = i0; /^\s+00\d0:/.test(tx[i] || ''); i++) tx[i].slice(9, 49).replace(/[0-9A-F]{2}/g, h => { hex.push(h); return ''; }); const [at, n] = FIELD[r.v6 ? 6 : 4][r.f], rows = []; for (let i = 0; i < hex.length; i += 16) rows.push(hex.slice(i, i + 16));
  b.innerHTML = `<div class="cops-g"><p>${r.p}</p><div class="cops-out"><div class="cops-cmd">${esc(tx[i0 - 1])}</div><div class="cops-hex" role="group" aria-label="Octets du paquet">${rows.map((l, y) => `<span class="cops-off">${(y * 16).toString(16).toUpperCase().padStart(4, '0')}</span>${l.map((h, x) => `<button type="button" data-o="${y * 16 + x}" aria-label="octet ${y * 16 + x}, ${h}">${h}</button>`).join('')}`).join('')}</div></div></div>`; b.dataset.a = at;
  b.addEventListener('click', e => { const t = e.target.closest('[data-o]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const k = +t.dataset.o, y = k >= at && k < at + n; b.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; if (+x.dataset.o >= at && +x.dataset.o < at + n) x.classList.add('cops-good'); }); if (!y) t.classList.add('cops-picked'); done(y, r.w); });
}, solve, o.intro || 'Clique un octet du champ demandé.');

// ================================================================ 8. le bureau du concepteur : des documents, des décisions liées
// opts = { docs: [{ t, b }], rounds: [{ q, o: [4 choix], a, w }] }
W.copsDossier = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, good = 0; el.innerHTML = `<div class="cops-g"><div class="cops-desk"><div class="cops-docs"><div class="cops-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="cops-doc" tabindex="0"></div></div><div class="cops-dec"></div></div><div class="gfb" aria-live="polite"></div></div>`; const fb = (ok, h) => K.fb(el, ok, h);
  const doc = i => { $(el, '.cops-doc').innerHTML = o.docs[i].b; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = R[k]; $(el, '.cops-dec').innerHTML = `<p class="cops-steps">Décision ${k + 1} sur ${R.length}</p><p><b>${r.q}</b></p><div class="cops-ch">${r.o.map((t, i) => `<button type="button" class="cops-opt" data-i="${i}">${t}</button>`).join('')}</div>`; $(el, '.cops-dec').dataset.a = r.a; fb(true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'), t = e.target.closest('[data-i]'), n = e.target.closest('[data-next]'); if (d) { doc(+d.dataset.d); return; } if (n) { k++; ask(); return; } if (!t || t.disabled) return; const r = R[k], y = +t.dataset.i === r.a; if (y) good++; el.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('cops-good'); else if (x === t) x.classList.add('cops-picked'); });
    if (k + 1 < R.length) { fb(y, r.w); $(el, '.cops-dec').insertAdjacentHTML('beforeend', '<div class="cops-row"><button type="button" class="btn" data-next>Décision suivante</button></div>'); } else { fb(y, `${r.w}<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${R.length}.</b>`); solve(); }
  }); doc(0); ask();
};
})(typeof window !== 'undefined' ? window : globalThis);

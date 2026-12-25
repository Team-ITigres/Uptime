/* Uptime — cours ENAPERF : mini-jeux. Terminal guidé, topologie vivante, lecture de sorties et ateliers s'appuient tous sur
   le vrai simulateur du cours (G.EPF) : les réponses sont calculées, jamais recopiées. */
(function (G) {
'use strict';
const X = G.EPF, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES, C = X.K, H = C.H;
const $ = (r, s) => r.querySelector(s);

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {};
// siège – opérateur A – stade ; o.rt, o.st, o.op, o.sw : configuration ajoutée ; o.q1, o.q2 : qualité des deux liens
NET.wan = (o = {}) => ({ devs: ['sw-coeur01', 'rt-siege01', 'op-a', 'rt-stade01'], age: o.age || 7200, clk: o.clk, run: o.run, traffic: o.traffic || [], cc: o.cc, hosts: Object.assign({ 'pc-thomas': H.thomas, mon01: Object.assign({ col: Object.assign({ port: 2055, start: 0, allow: null }, o.col) }, H.mon), 'srv-stade01': H.stade }, o.hosts),
  links: [['pc-thomas', 'sw-coeur01:Gi1/0/1'], ['mon01', 'sw-coeur01:Gi1/0/2'], C.CR, ...C.WANA(o.q1, o.q2), ['rt-stade01:Gi0/0/1', 'srv-stade01'], ...(o.links || [])],
  cfg: { 'sw-coeur01': C.COEUR([[1, 10, 'pc-thomas'], [2, 20, 'mon01'], ...(o.ports || [])], o.sw), 'op-a': C.OPA(o.op), 'rt-siege01': C.SIEGE('ip route 10.40.0.0 255.255.0.0 172.16.1.2\n' + (o.rt || '')), 'rt-stade01': C.STADE('ip route 10.10.0.0 255.255.0.0 172.16.1.5\n' + (o.st || ''), { ntp: o.ntp }) } });
// deux opérateurs, pour les objets suivis
NET.dual = (o = {}) => { const n = NET.wan({ age: o.age }); n.devs.push('op-b'); n.links.push(...C.WANB()); n.cfg['op-b'] = C.OPB; n.cfg['rt-siege01'] = C.SIEGE(`${C.BS}\nip route 10.40.255.1 ${C.HOST} 172.16.1.2\n${o.rt || ''}`); n.cfg['rt-stade01'] = C.STADE(`${C.BT}\nip sla responder\nip route 10.10.255.1 ${C.HOST} 172.16.1.5\n${o.st || 'ip route 10.10.0.0 255.255.0.0 172.16.1.5'}`); return n; };
const TW = (n, w) => `track ${n} ip sla ${n} ${w || 'reachability'}`;
NET.suivi = (list, x = '') => `${C.SLA(10, 'icmp-echo 10.40.255.1 source-interface Gi0/0/0', { f: 10 })}\n${C.SLA(20, 'icmp-echo 172.16.1.6 source-interface Gi0/0/0', { f: 10 })}\n${TW(10)}\n${TW(20)}\n${list}\nip route 10.40.0.0 255.255.0.0 172.16.1.2 track 30\nip route 10.40.0.0 255.255.0.0 172.16.2.2 10\n${x}`;
NET.suiviSt = `${C.SLA(10, 'icmp-echo 10.10.255.1 source-interface Gi0/0/0', { f: 10 })}\n${TW(10)}\nip route 10.10.0.0 255.255.0.0 172.16.1.5 track 10\nip route 10.10.0.0 255.255.0.0 172.16.2.5 10`;
// trafic mesuré par NetFlow : une copie de fichiers, la billetterie, et un ping de supervision
NET.TR = [C.T('pc-thomas', 'srv-stade01', 445, 2400, 1400, [900, 60], { sp: 51003 }), C.T('pc-thomas', 'srv-stade01', 443, 120, 300, [160, 1100], { sp: 51001 }), C.T('mon01', 'srv-stade01', 443, 4, 120, [4, 300], { sp: 52001 })];
NET.flux = (o = {}) => NET.wan(Object.assign({ traffic: NET.TR, age: 9000 }, o));
const POS = X.POS = {
  wan: { 'pc-thomas': [70, 80], mon01: [70, 250], 'sw-coeur01': [210, 165], 'rt-siege01': [360, 165], 'op-a': [490, 165], 'rt-stade01': [610, 165], 'srv-stade01': [705, 80] },
  dual: { 'pc-thomas': [70, 170], 'sw-coeur01': [190, 170], 'rt-siege01': [330, 170], 'op-a': [470, 75], 'op-b': [470, 265], 'rt-stade01': [610, 170], 'srv-stade01': [705, 170] } };
const mk = (net, view) => E.createLab({ id: 'enaperf-jeu', view: view || '', net });
// sortie réelle d'une commande sur un réseau miniature ; pre = commandes jouées avant
X.sortie = (net, dev, cmd, pre) => { const L = mk(net), S = E.session(L, dev); if (S.kind === 'ios') E.exec(S, 'enable'); (pre || []).forEach(c => E.exec(S, c)); const r = E.exec(S, cmd).out || ''; return (r + '\n' + L.R[dev].out.splice(0).join('\n')).replace(/^\n+|\n+$/g, ''); };

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.epfIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (o.priv !== false && X.isDev(L.D[n])) E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="epf-jg"><div class="epf-jtask" aria-live="polite"></div>${devs.length > 1 ? `<div class="epf-jtabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="epf-jterm"><pre class="epf-jscr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="epf-jline"><span class="epf-jpr"></span><input type="text" class="epf-jin" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="epf-jrow"><button type="button" class="btn ghost epf-jhint">Montre-moi la commande</button><span class="epf-jsteps"></span></div></div>`;
  const scr = $(el, '.epf-jscr'), inp = $(el, '.epf-jin'), pr = $(el, '.epf-jpr'), task = $(el, '.epf-jtask');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S); el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.epf-jsteps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.epf-jhint').hidden = done;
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
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.epf-jhint')) { const s = o.steps[k]; if (s.dev && devs.includes(s.dev)) cur = s.dev; draw(); inp.value = s.sol; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.epf = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.epfLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="epf-jg"><p>${r.p}</p><div class="epf-jout" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="epf-jcmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="epf-jln" data-i="${i}">${esc(x)}</button>` : '<div class="epf-jln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('epf-jgood'); }); if (i !== good) t.classList.add('epf-jpicked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. topologie vivante : provoque des pannes, observe
/* opts = { net, view, pos, seg, acts: [{ t, off, on(L), undo(L) }], goals: [{ t, c(L, A) }], info(L, A) } */
W.epfPanne = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net(), o.view), A = E.api, st = o.acts.map(() => false); let k = 0; const lab = { pos: o.pos, seg: o.seg, view: o.view, routers: {} };
  el.innerHTML = `<div class="epf-jg"><p class="epf-jtask" aria-live="polite"></p><div class="epf-jtopo"><svg viewBox="0 0 760 340" class="tsvg" role="img" aria-label="Topologie"></svg></div><p class="epf-jinfo" aria-live="polite"></p><div class="epf-jrow epf-jacts">${o.acts.map((a, i) => `<button type="button" class="btn ghost" data-i="${i}" aria-pressed="false">${a.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const draw = () => { E.drawTopo($(el, 'svg'), lab, L, null, G.ROUTER_SVG, esc); $(el, '.epf-jinfo').innerHTML = o.info(L, A); el.querySelectorAll('[data-i]').forEach((b, i) => { b.setAttribute('aria-pressed', st[i]); b.classList.toggle('epf-jon', st[i]); b.innerHTML = st[i] ? o.acts[i].off : o.acts[i].t; }); $(el, '.epf-jtask').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à jouer avec le réseau, ou passe à la suite.'; };
  const fb = (ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; st[i] = !st[i]; (st[i] ? o.acts[i].on : o.acts[i].undo)(L); X.spend(L, o.wait || 65); if (k < o.goals.length && o.goals[k].c(L, A)) { fb(true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(); });
  draw(); fb(true, o.intro || 'Utilise les boutons, observe la topologie.');
};


// ================================================================ ateliers à réglettes et à choix : ossature commune
/* o.ctl = [{ k, t, min, max, step, v, f(v) }] (réglettes) ou { k, t, opt: [[valeur, texte]], v } (listes) ; view(v) rend le
   HTML du résultat et l'objet à juger ; un défi est jugé quand la réglette est relâchée. */
function atelier(el, goals, ctl, view, solve, end) {
  const v = Object.fromEntries(ctl.map(c => [c.k, c.v])); let k = 0;
  el.innerHTML = `<div class="epf-jg"><p class="epf-jtask" aria-live="polite"></p>${ctl.filter(c => c.opt).length ? `<div class="epf-jpicks">${ctl.filter(c => c.opt).map(c => `<label class="epf-jpick"><span>${c.t}</span><select data-k="${c.k}">${c.opt.map(([x, t]) => `<option value="${esc(x)}" ${x === c.v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join('')}</div>` : ''}${ctl.filter(c => !c.opt).map(c => `<label class="epf-jsl"><span>${c.t}</span><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.v}" data-k="${c.k}"><output></output></label>`).join('')}<div class="epf-jview"></div><div class="gfb"></div></div>`;
  const draw = () => { const r = view(v); $(el, '.epf-jview').innerHTML = r.html; ctl.filter(c => !c.opt).forEach(c => { $(el, `input[data-k=${c.k}]`).parentElement.querySelector('output').textContent = c.f ? c.f(v[c.k]) : v[c.k]; }); $(el, '.epf-jtask').innerHTML = k < goals.length ? `<b>Défi ${k + 1} sur ${goals.length}.</b> ${goals[k].t}` : `<b>${end || 'Tous les défis sont relevés.'}</b> Continue à jouer, ou passe à la suite.`; return r; };
  const take = e => { const s = e.target.closest('[data-k]'); if (!s) return false; v[s.dataset.k] = s.tagName === 'SELECT' ? s.value : +s.value; return true; };
  el.addEventListener('input', e => { if (take(e)) draw(); });
  el.addEventListener('change', e => { if (!take(e)) return; const r = draw(); if (k < goals.length && goals[k].c(r, v)) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${goals[k].w}`; k++; if (k === goals.length) solve(); draw(); } });
  draw();
}
const tab = (h, r) => `<div class="epf-jscrx"><table class="epf-jtab"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r.map(x => `<tr>${x.map(c => Array.isArray(c) ? `<td class="${c[1] ? 'epf-jyes' : 'epf-jnon'}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const nb = (x, d = 2) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

// ================================================================ 4. la note de voix
W.epfMos = (el, o = {}, solve = () => {}) => atelier(el, o.goals, [{ k: 'c', t: 'Codec', opt: [['g711alaw', 'G.711 (64 kbit/s)'], ['g729a', 'G.729 (8 kbit/s)']], v: 'g711alaw' }, { k: 'd', t: 'délai dans un sens', min: 5, max: 400, step: 5, v: 20, f: x => x + ' ms' }, { k: 'p', t: 'perte de paquets', min: 0, max: 10, step: 0.5, v: 0, f: x => nb(x, 1) + ' %' }], v => {
  const r = X.voice(v.c, v.d, v.p), q = r.mos >= 4 ? 'bonne' : r.mos >= 3.6 ? 'correcte' : r.mos >= 3.1 ? 'pénible' : 'inutilisable'; return { mos: r.mos, icpif: r.icpif, html: `<div class="epf-jbar"><i style="width:${(r.mos - 1) / 4 * 100}%"></i><span>MOS ${nb(r.mos)} · ICPIF ${r.icpif} · conversation ${q}</span></div><p class="epf-jinfo">Pour l'oreille : 4 et plus, on oublie le réseau. Sous 3,6, les gens se plaignent. Sous 3,1, ils raccrochent.</p>` };
}, solve, 'Tu sais ce qui abîme une voix.');

// ================================================================ 5. deux horloges, un aller-retour
W.epfHorloge = (el, o = {}, solve = () => {}) => atelier(el, o.goals, [{ k: 'a', t: 'vrai délai aller (SD)', min: 2, max: 40, step: 1, v: 10, f: x => x + ' ms' }, { k: 'r', t: 'vrai délai retour (DS)', min: 2, max: 40, step: 1, v: 10, f: x => x + ' ms' }, { k: 'e', t: 'avance de l\'horloge du stade', min: -30, max: 30, step: 1, v: 0, f: x => (x > 0 ? '+' : '') + x + ' ms' }], v => {
  const sd = v.a + v.e, ds = v.r - v.e, ok = sd > 0 && ds > 0, bar = (t, x, k) => `<div class="epf-jbar"><i style="width:${Math.max(0, Math.min(100, x / 80 * 100))}%"></i><span>${t} : ${k ? x + ' ms' : 'écarté'}</span></div>`;
  return { sd, ds, ok, rtt: v.a + v.r, html: `${bar('Latest RTT', v.a + v.r, true)}${bar('Source to Destination', sd, ok)}${bar('Destination to Source', ds, ok)}<p class="epf-jinfo">${ok ? `Affiché : <b>${sd}</b> à l'aller, <b>${ds}</b> au retour. Réel : ${v.a} et ${v.r}.` : 'Un délai négatif n\'existe pas : IOS XE écarte la mesure. <code>Number of Latency one-way Samples: 0</code>.'}</p>` };
}, solve, 'Les horloges n\'ont plus de secret.');

// ================================================================ 6. la sonde bien placée : cible, classe, nombre de paquets
const SOND = { dst: [['10.40.255.1', '10.40.255.1 (Loopback0 du stade)'], ['10.40.30.1', '10.40.30.1 (réseau voix du stade)']], tos: [['0', 'tos 0 (rien d\'écrit)'], ['184', 'tos 184 (EF)']], n: [['', 'par défaut (10 paquets)'], ['num-packets 100', 'num-packets 100'], ['codec g711alaw', 'codec g711alaw (1000 paquets)']] };
W.epfSonde = (el, o = {}, solve = () => {}) => atelier(el, o.goals, [{ k: 'dst', t: 'Cible', opt: SOND.dst, v: '10.40.255.1' }, { k: 'tos', t: 'Marquage', opt: SOND.tos, v: '0' }, { k: 'n', t: 'Paquets', opt: SOND.n, v: '' }], v => {
  const n = NET.dual({ st: `ip route 10.10.0.0 255.255.0.0 172.16.1.5\n${C.L3('Gi0/0/3', '10.40.30.1', C.P24)}` }); n.links = n.links.map(l => l[0] === 'rt-siege01:Gi0/0/2' ? [l[0], l[1], { q: { ab: { be: [9, 0.0005, 0.5], ef: [16, 0.045, 14] }, ba: { be: [9, 0.0005, 0.5], ef: [10, 0.004, 2] } } }] : l).concat([['rt-stade01:Gi0/0/3', 'tel-regie']]); n.hosts['tel-regie'] = H.telR;
  n.cfg['rt-siege01'] += `\nip route 10.40.0.0 255.255.0.0 172.16.1.2\nip route 10.40.30.0 255.255.255.0 172.16.2.2\nip sla 20\n udp-jitter ${v.dst} 5000${v.n ? ' ' + v.n : ''}\n  tos ${v.tos}\nip sla schedule 20 life forever start-time now`; const L = mk(n), r = L.c.sla['rt-siege01|20'], by = E.api.via(L, 'rt-siege01', v.dst) === '172.16.2.2' ? 'B' : 'A';
  return { by, r, html: `<pre class="epf-jcfg">ip sla 20\n udp-jitter ${v.dst} 5000${v.n ? ' ' + v.n : ''}\n  tos ${v.tos}</pre>${tab(['', 'ta sonde', 'la voix'], [['Opérateur', [by, by === 'B'], 'B'], ['Classe', [v.tos === '184' ? 'EF' : 'défaut', v.tos === '184'], 'EF'], ['Paquets par mesure', String(r.N || 0), '50 par seconde'], ['Perte aller', `${r.lsd} sur ${r.N}`, '4,5 %'], ['Gigue aller', `${r.jS} ms`, '14 ms']])}` };
}, solve, 'Ta sonde vit la même chose que la voix.');

// ================================================================ 7. objets suivis : qui a le dernier mot ?
W.epfListe = (el, o = {}, solve = () => {}) => {
  const N = [['10', 'écho vers le stade', 10], ['20', 'gigue vers le stade', 20], ['40', 'interface Gi0/0/0', 10]], st = { 10: true, 20: true, 40: true }, OPS = [['and', 'list boolean and'], ['or', 'list boolean or'], ['pct', 'list threshold percentage · up 60 down 40'], ['wgt', 'list threshold weight · up 30 down 20']]; let op = 'and', was = true, k = 0;
  el.innerHTML = `<div class="epf-jg"><p class="epf-jtask" aria-live="polite"></p><div class="epf-jpicks"><label class="epf-jpick"><span>track 30</span><select data-op>${OPS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label></div><div class="epf-jrow">${N.map(([n, t]) => `<button type="button" class="btn ghost epf-jkey" data-n="${n}" aria-pressed="true"></button>`).join('')}</div><pre class="epf-jcfg"></pre><p class="epf-jinfo" aria-live="polite"></p><div class="gfb"></div></div>`;
  const calc = () => { const u = N.filter(([n]) => st[n]), pct = Math.round(100 * u.length / N.length), w = u.reduce((a, x) => a + x[2], 0); return { pct, w, up: op === 'and' ? u.length === 3 : op === 'or' ? u.length > 0 : op === 'pct' ? (pct >= 60 ? true : pct <= 40 ? false : was) : w >= 30 ? true : w <= 20 ? false : was, n: u.length }; };
  const draw = r => { el.querySelectorAll('[data-n]').forEach(b => { const x = N.find(z => z[0] === b.dataset.n), u = st[x[0]]; b.classList.toggle('epf-jon', u); b.setAttribute('aria-pressed', u); b.innerHTML = `object ${x[0]} : ${u ? 'Up' : 'Down'}<small>${x[1]}${op === 'wgt' ? `, poids ${x[2]}` : ''}</small>`; }); $(el, '.epf-jcfg').textContent = `track 30 ${OPS.find(x => x[0] === op)[1].split(' · ')[0]}\n${N.map(x => ` object ${x[0]}${op === 'wgt' ? ' weight ' + x[2] : ''}`).join('\n')}${op === 'pct' ? '\n threshold percentage up 60 down 40' : op === 'wgt' ? '\n threshold weight up 30 down 20' : ''}`; $(el, '.epf-jinfo').innerHTML = `Objet 30 : <b>${r.up ? 'Up' : 'Down'}</b>${op === 'pct' ? ` (${r.pct} %)` : op === 'wgt' ? ` (${r.w}/40)` : ` (${r.n} sur 3)`}. La route par l'opérateur A est ${r.up ? 'dans la table' : 'retirée'}.`; $(el, '.epf-jtask').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Vote maîtrisé.</b> Continue à jouer, ou passe à la suite.'; };
  const go = () => { const r = calc(); was = r.up; draw(r); if (k < o.goals.length && o.goals[k].c(Object.assign({ op, st }, r))) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); draw(r); } };
  el.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) { st[b.dataset.n] = !st[b.dataset.n]; go(); } }); el.addEventListener('change', e => { if (e.target.closest('[data-op]')) { op = e.target.value; was = N.every(([n]) => st[n]); go(); } }); draw(calc());
};

// ================================================================ 8. modèles et redémarrage : combien de temps sans rien lire ?
W.epfModele = (el, o = {}, solve = () => {}) => atelier(el, o.goals, [{ k: 't', t: 'template data timeout', min: 1, max: 60, step: 1, v: 30, f: x => x * 60 + ' s' }, { k: 'r', t: 'redémarrage du collecteur', min: 0, max: 59, step: 1, v: 20, f: x => '10 h ' + String(x).padStart(2, '0') }], v => {
  const next = v.r === 0 ? 0 : Math.ceil(v.r / v.t) * v.t, dark = next - v.r, W0 = 640, x = m => 24 + m / 120 * (W0 - 48), ticks = []; for (let m = 0; m <= 120; m += v.t) ticks.push(m);
  return { dark, html: `<svg class="epf-jfrise" viewBox="0 0 ${W0} 112" role="img" aria-label="Frise de 10 h à 12 h : collecteur aveugle pendant ${dark} minutes"><rect class="ok" x="${x(0)}" y="40" width="${x(v.r) - x(0)}" height="26"/><rect class="ko" x="${x(v.r)}" y="40" width="${Math.max(0, x(Math.min(120, next)) - x(v.r))}" height="26"/><rect class="ok" x="${x(Math.min(120, next))}" y="40" width="${Math.max(0, x(120) - x(Math.min(120, next)))}" height="26"/>${ticks.map(m => `<path class="tp" d="M${x(m)},34v38"/>`).join('')}<path class="rs" d="M${x(v.r)},22v56"/><text x="${x(v.r)}" y="16" text-anchor="${v.r > 50 ? 'end' : 'start'}">redémarrage</text>${[0, 30, 60, 90, 120].map(m => `<text x="${x(m)}" y="98" text-anchor="${m === 0 ? 'start' : m === 120 ? 'end' : 'middle'}">${10 + Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}</text>`).join('')}</svg><p class="epf-jinfo">Traits verticaux : un modèle passe. Bloc rouge : les données arrivent et personne ne sait les lire. Aveugle pendant <b>${dark} min</b>.</p>` };
}, solve, 'Tu sais pourquoi un collecteur se tait.');

// ================================================================ 9. le compte juste : sens, échantillonnage, options
W.epfCompte = (el, o = {}, solve = () => {}) => atelier(el, o.goals, [{ k: 'p', t: 'Où compter ?', opt: [['lan', 'input sur Gi0/0/1 (LAN) seulement'], ['in', 'input sur Gi0/0/0 et Gi0/0/1'], ['io', 'input et output partout'], ['wan', 'input et output sur Gi0/0/0 (WAN)']], v: 'io' }, { k: 's', t: 'Échantillonnage', opt: [['1', 'aucun'], ['100', '1 paquet sur 100']], v: '1' }, { k: 'o', t: 'Option exportée', opt: [['', 'aucune'], ['interface-table', 'option interface-table'], ['sampler-table', 'option sampler-table']], v: '' }], v => {
  const on = { lan: ['Gi0/0/1 input'], in: ['Gi0/0/0 input', 'Gi0/0/1 input'], io: ['Gi0/0/0 input', 'Gi0/0/0 output', 'Gi0/0/1 input', 'Gi0/0/1 output'], wan: ['Gi0/0/0 input', 'Gi0/0/0 output'] }[v.p], L = mk(NET.flux({ rt: C.FNF({ on, samp: v.s === '100' ? 100 : 0, opt: v.o ? [v.o] : [] }) })), r = E.api.ratio(L, 'mon01', 'rt-siege01'), real = L.c.tr.reduce((a, t) => a + (t.w.l3.some(z => z.d === 'rt-siege01' && z.in && z.out) ? t.pps * t.len * 8 : 0), 0) / 1e6;
  return { r, html: `<pre class="epf-jcfg">${on.map(x => `interface ${x.split(' ')[0]}\n ip flow monitor FM-AURORA${v.s === '100' ? ' sampler S-CENT' : ''} ${x.split(' ')[1]}`).join('\n')}${v.o ? `\nflow exporter FE-MON01\n option ${v.o}` : ''}</pre>${tab(['', 'Mbit/s'], [['show interfaces (la vérité)', nb(real, 1)], ['nfdump sur mon01', [nb(real * r, r < 0.1 ? 2 : 1), Math.abs(r - 1) < 0.05]]])}<p class="epf-jinfo">${Math.abs(r - 1) < 0.05 ? 'Les deux chiffres concordent.' : r > 1 ? `Le rapport est de ${nb(r, 1)} : des paquets sont comptés plusieurs fois.` : r < 0.05 ? 'Cent fois trop peu : le collecteur ignore l\'échantillonnage.' : `Il manque ${Math.round((1 - r) * 100)} % du trafic : un sens n\'est pas vu.`}</p>` };
}, solve, 'Un compte rond, enfin.');

// ================================================================ 10. Catalyst Center sur un réseau miniature
/* opts = { net, steps: [{ t, c(L, A), w }] } : la vraie console, montée dans le navigateur simulé, avec plusieurs consignes. */
W.epfCC = (el, o = {}, solve = () => {}) => {
  const L = E.createLab({ id: 'enaperf-7', consoles: ['cc'], net: o.net() }), wm = G.Uptime && G.Uptime.wm; let k = 0;
  el.innerHTML = '<div class="epf-jg"><p class="epf-jtask" aria-live="polite"></p><div class="gfb"></div><div class="u-exmount"></div></div>';
  const say = () => { $(el, '.epf-jtask').innerHTML = k < o.steps.length ? `<b>Étape ${k + 1} sur ${o.steps.length}.</b> ${o.steps[k].t}` : '<b>Enquête terminée.</b> Continue à explorer, ou passe à la suite.'; };
  const check = () => { let y = false; try { y = k < o.steps.length && !!o.steps[k].c(L, E.api); } catch (e) { y = false; } if (!y) return; const f = $(el, '.gfb'); f.className = 'gfb ok'; f.innerHTML = `<b>Oui.</b> ${o.steps[k].w}`; k++; say(); if (k === o.steps.length) solve(); };
  say(); const bf = wm.browser($(el, '.u-exmount'), E.consoles(L)[0], { L, api: E.api, onChange: check });
  const t = setInterval(() => { if (!el.isConnected) { clearInterval(t); bf.destroy(); } }, 1000);
};
})(typeof window !== 'undefined' ? window : globalThis);

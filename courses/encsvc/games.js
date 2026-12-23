/* Uptime — cours ENCSVC : mini-jeux. Terminal guidé, topologie vivante et lecture de sorties utilisent le vrai
   simulateur du cours (G.SVC) ; les élections (BMCA, HSRP, VRRP) et les adresses NAT sont calculées, jamais recopiées. */
(function (G) {
'use strict';
const X = G.SVC, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES;
const $ = (r, s) => r.querySelector(s);
const code = s => `<code class="evs-mono">${esc(s)}</code>`;
function choices(box, opts, onPick) {
  const b = document.createElement('div'); b.className = 'evs-ch'; b.setAttribute('role', 'group');
  opts.forEach((o, k) => { const t = document.createElement('button'); t.type = 'button'; t.className = 'btn evs-opt'; t.dataset.k = k; t.innerHTML = o; t.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); t.classList.add('evs-picked'); onPick(k); }); b.appendChild(t); });
  box.appendChild(b); return { good: k => b.querySelectorAll('button')[k].classList.add('evs-good') };
}

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {};
const ntpH = (ip, st, ref, off, keys) => ({ ip: ip + '/24', gw: '10.10.20.1', ntp: { st, ref, off: off || 0, keys } });
NET.ntp = (cfg, o = {}) => ({ devs: ['sw-coeur01'], hosts: Object.assign({ 'srv-ntp01': ntpH('10.10.20.123', 2, '192.0.2.123', 0, { 10: 'Auror4Temps' }), 'srv-ntp02': ntpH('10.10.20.124', 2, '192.0.2.123', 0, { 10: 'Auror4Temps' }) }, o.nas ? { 'nas-video': ntpH('10.10.20.200', 3, '192.0.2.10', 95000) } : {}),
  segs: [{ id: 'V20', kind: 'lan', ends: ['srv-ntp01', 'srv-ntp02', ...(o.nas ? ['nas-video'] : []), 'sw-coeur01:Vl20'] }], clk: { 'sw-coeur01': o.off == null ? -61000 : o.off }, cfg: { 'sw-coeur01': 'hostname sw-coeur01\ninterface Loopback0\n ip address 10.10.99.1 255.255.255.255\ninterface Vlan20\n ip address 10.10.20.1 255.255.255.0\n' + (cfg || '') } });
NET.chain = () => ({ devs: ['sw-coeur01', 'rt-siege01'], hosts: { 'srv-ntp01': ntpH('10.10.20.123', 2, '192.0.2.123'), 'srv-ntp02': ntpH('10.10.20.124', 3, '192.0.2.77') }, segs: [{ id: 'V20', kind: 'lan', ends: ['srv-ntp01', 'srv-ntp02', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }],
  cfg: { 'sw-coeur01': 'hostname sw-coeur01\ninterface Vlan20\n ip address 10.10.20.1 255.255.255.0\ninterface Te1/1/1\n no switchport\n ip address 10.10.254.1 255.255.255.252\nntp master 7\nntp server 10.10.20.123\nntp server 10.10.20.124', 'rt-siege01': 'hostname rt-siege01\ninterface Gi0/0/1\n ip address 10.10.254.2 255.255.255.252\n no shutdown\nip route 10.10.0.0 255.255.0.0 10.10.254.1\nntp server 10.10.254.1' } });
NET.ptp = (c1 = '', c2 = '') => ({ devs: ['sw-regie01', 'sw-regie02'], hosts: { 'gm-regie': { ip: '10.40.90.10/24', ptp: { cls: 6, acc: 33, vr: 20061 } }, 'mel-audio': { ip: '10.40.90.20/24', ptp: { cls: 248, acc: 254, vr: 16640 } }, 'cam-01': { ip: '10.40.90.31/24', ptp: { slave: true, cls: 255 } } },
  segs: [{ id: 'A', ends: ['gm-regie', 'sw-regie01:Gi1/0/1'] }, { id: 'B', ends: ['mel-audio', 'sw-regie01:Gi1/0/2'] }, { id: 'C', ends: ['sw-regie01:Te1/1/1', 'sw-regie02:Te1/1/1'] }, { id: 'D', ends: ['sw-regie02:Gi1/0/1', 'cam-01'] }], cfg: { 'sw-regie01': 'hostname sw-regie01\nptp mode boundary delay-req\n' + c1, 'sw-regie02': 'hostname sw-regie02\nptp mode boundary delay-req\n' + c2 } });
NET.nat = (cfg = '', o = {}) => ({ devs: ['rt-siege01'], hosts: { 'pc-thomas': { ip: '10.10.10.35/24', gw: '10.10.10.1' }, 'adm-ql01': { ip: '10.10.10.21/24', gw: '10.10.10.1' }, web01: { ip: '10.10.10.80/24', gw: '10.10.10.1', svc: ['tcp/443', 'tcp/80', 'tcp/22'] }, 'www-ext': { ip: '192.0.2.80/24', gw: '192.0.2.1', svc: ['tcp/443', 'tcp/80'] }, 'client-ext': { ip: '192.0.2.50/24', gw: '192.0.2.1' } },
  segs: [{ id: 'LAN', kind: 'lan', ends: ['pc-thomas', 'adm-ql01', 'web01', 'rt-siege01:Gi0/0/1'] }, { id: 'WAN1', ends: ['rt-siege01:Gi0/0/0', 'internet:WAN1'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'client-ext', 'internet:INET'] }], cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/28' } } }, traffic: o.idle ? [] : [{ from: 'pc-thomas', to: '192.0.2.80' }, { from: 'adm-ql01', to: '192.0.2.80' }].concat(o.ext ? [{ from: 'client-ext', to: '203.0.113.10' }] : []),
  cfg: { 'rt-siege01': `hostname rt-siege01\ninterface Gi0/0/0\n ip address 203.0.113.2 255.255.255.240\n no shutdown\n${o.bare ? '' : ' ip nat outside\n'}interface Gi0/0/1\n ip address 10.10.10.1 255.255.255.0\n no shutdown\n${o.bare ? '' : ' ip nat inside\n'}ip route 0.0.0.0 0.0.0.0 203.0.113.1\nip access-list standard NAT-LAN\n permit 10.10.10.0 0.0.0.255\n` + cfg } });
NET.fh = (c1 = '', c2 = '', g1 = '', g2 = '') => ({ devs: ['rt-siege01', 'rt-siege02'], hosts: { 'pc-thomas': { ip: '10.10.10.35/24', gw: '10.10.10.1' }, 'www-ext': { ip: '192.0.2.80/24', gw: '192.0.2.1', svc: ['tcp/443'] } },
  segs: [{ id: 'V10', kind: 'lan', ends: ['pc-thomas', 'rt-siege01:Gi0/0/1', 'rt-siege02:Gi0/0/1'] }, { id: 'WAN1', ends: ['rt-siege01:Gi0/0/0', 'internet:WAN1'] }, { id: 'WAN2', ends: ['rt-siege02:Gi0/0/0', 'internet:WAN2'] }, { id: 'INET', kind: 'lan', ends: ['www-ext', 'internet:INET'] }], cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/28' }, WAN2: { gw: '198.51.100.1', net: '198.51.100.0/28' } } },
  cfg: Object.fromEntries([[1, '203.0.113.', c1, g1], [2, '198.51.100.', c2, g2]].map(([n, w, c, g]) => ['rt-siege0' + n, `hostname rt-siege0${n}\n${g}\ntrack 1 interface Gi0/0/0 line-protocol\nip access-list standard NAT-LAN\n permit 10.10.10.0 0.0.0.255\ninterface Gi0/0/0\n ip address ${w}2 255.255.255.240\n ip nat outside\n no shutdown\ninterface Gi0/0/1\n ip address 10.10.10.${n + 1} 255.255.255.0\n ip nat inside\n no shutdown\n${c}\nip nat inside source list NAT-LAN interface Gi0/0/0 overload\nip route 0.0.0.0 0.0.0.0 ${w}1`])) });
const POS = X.POS = {
  chain: { 'srv-ntp01': [90, 70], 'srv-ntp02': [90, 240], V20: [240, 155], 'sw-coeur01': [410, 155], 'rt-siege01': [630, 155] }, ptp: { 'gm-regie': [100, 70], 'mel-audio': [100, 240], 'sw-regie01': [290, 155], 'sw-regie02': [500, 155], 'cam-01': [670, 155] },
  fh: { 'pc-thomas': [90, 155], V10: [220, 155], 'rt-siege01': [380, 75], 'rt-siege02': [380, 240], internet: [560, 155], INET: [640, 155], 'www-ext': [705, 90] } };
const mk = (net, view) => E.createLab({ id: 'encsvc-jeu', view: view || '', net });
// sortie réelle d'une commande sur un réseau miniature
X.sortie = (net, dev, cmd, view) => { const L = mk(net, view), S = E.session(L, dev); E.exec(S, 'enable'); return (E.exec(S, cmd).out || '').replace(/^\n+|\n+$/g, ''); };

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.evsIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (o.priv !== false && X.isDev(L.D[n])) E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="evs-g"><div class="evs-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="evs-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="evs-term"><pre class="evs-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="evs-line"><span class="evs-pr"></span><input type="text" class="evs-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="evs-row"><button type="button" class="btn ghost evs-hint">Montre-moi la commande</button><span class="evs-steps"></span></div></div>`;
  const scr = $(el, '.evs-scr'), inp = $(el, '.evs-in'), pr = $(el, '.evs-pr'), task = $(el, '.evs-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S); el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.evs-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.evs-hint').hidden = done;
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
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.evs-hint')) { const s = o.steps[k]; if (s.dev && devs.includes(s.dev)) cur = s.dev; draw(); inp.value = s.sol; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.evs = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.evsLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="evs-g"><p>${r.p}</p><div class="evs-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="evs-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="evs-ln" data-i="${i}">${esc(x)}</button>` : '<div class="evs-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('evs-good'); }); if (i !== good) t.classList.add('evs-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. topologie vivante : provoque des pannes, observe
/* opts = { net, view, pos, seg, acts: [{ t, off, on(L), undo(L) }], goals: [{ t, c(L, A) }], info(L, A) } */
W.evsPanne = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net(), o.view), A = E.api, st = o.acts.map(() => false); let k = 0; const lab = { pos: o.pos, seg: o.seg, view: o.view, routers: {} };
  el.innerHTML = `<div class="evs-g"><p class="evs-task" aria-live="polite"></p><div class="evs-topo"><svg viewBox="0 0 760 340" class="tsvg" role="img" aria-label="Topologie"></svg></div><p class="evs-info" aria-live="polite"></p><div class="evs-row evs-acts">${o.acts.map((a, i) => `<button type="button" class="btn ghost" data-i="${i}" aria-pressed="false">${a.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const draw = () => { E.drawTopo($(el, 'svg'), lab, L, null, G.ROUTER_SVG, esc); $(el, '.evs-info').innerHTML = o.info(L, A); el.querySelectorAll('[data-i]').forEach((b, i) => { b.setAttribute('aria-pressed', st[i]); b.classList.toggle('evs-on', st[i]); b.innerHTML = st[i] ? o.acts[i].off : o.acts[i].t; }); $(el, '.evs-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à jouer avec le réseau, ou passe à la suite.'; };
  const fb = (ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; st[i] = !st[i]; (st[i] ? o.acts[i].on : o.acts[i].undo)(L); L.t += 65; X.compute(L); if (k < o.goals.length && o.goals[k].c(L, A)) { fb(true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(); });
  draw(); fb(true, o.intro || 'Utilise les boutons, observe la topologie.');
};

// ================================================================ 4. NAT : quelles adresses à cet endroit ?
/* rounds = [{ il, ilp, ig, igp, og, ogp, at: 'in' | 'out', dir: 'aller' | 'retour', w }] */
W.evsNat = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const L1 = `${r.il}:${r.ilp}`, G1 = `${r.ig}:${r.igp}`, O1 = `${r.og}:${r.ogp}`, me = r.at === 'in' ? L1 : G1, good = r.dir === 'aller' ? [me, O1] : [O1, me];
  const cand = [[L1, O1], [G1, O1], [O1, G1], [O1, L1]], gi = cand.findIndex(c => c[0] === good[0] && c[1] === good[1]);
  b.innerHTML = `<div class="evs-g"><p>${r.p}</p><div class="evs-path" aria-hidden="true"><span class="evs-node">${esc(r.who || 'poste')}</span><span class="evs-wire ${r.at === 'in' ? 'on' : ''}"><i>${r.dir === 'aller' ? '→' : '←'}</i> inside</span><span class="evs-node rt">rt-siege01</span><span class="evs-wire ${r.at === 'out' ? 'on' : ''}"><i>${r.dir === 'aller' ? '→' : '←'}</i> outside</span><span class="evs-node">${esc(r.far || 'serveur')}</span></div><p>Quelle paire <b>source / destination</b> lit-on dans l'en-tête à l'endroit surligné ?</p></div>`;
  const ch = choices($(b, '.evs-g'), cand.map(c => `source ${code(c[0])}<br>destination ${code(c[1])}`), k => { ch.good(gi); done(k === gi, r.w); });
}, solve, o.intro || 'Un paquet, un endroit du trajet : à toi de lire son en-tête.');

// ================================================================ 5. BMCA : élire le grandmaster
const CRIT = ['priority1', 'la classe', 'la précision', 'la variance', 'priority2', 'l\'identité'];
W.evsBmca = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const s = r.c.map((c, i) => Object.assign({ i }, c)).sort(X.dsCmp), win = s[0], a = X.ds(s[0]), z = X.ds(s[1]), k = a.findIndex((v, i) => v !== z[i]);
  b.innerHTML = `<div class="evs-g"><p>${r.p}</p><div class="evs-scrx"><table class="evs-tab"><thead><tr><th>Horloge</th><th>priority1</th><th>Class</th><th>Accuracy</th><th>Variance</th><th>priority2</th><th>Clock Identity</th></tr></thead><tbody>${r.c.map(c => `<tr><th scope="row">${esc(c.n)}</th><td>${c.p1}</td><td>${c.cls}</td><td>${X.ACC[c.acc]}</td><td>${c.vr}</td><td>${c.p2}</td><td>${X.euiTxt(c.id)}</td></tr>`).join('')}</tbody></table></div></div>`;
  const ch = choices($(b, '.evs-g'), r.c.map(c => esc(c.n)), i => { ch.good(win.i); done(i === win.i, `<b>${esc(win.n)}</b> l'emporte : c'est ${CRIT[k]} qui départage (la plus petite valeur gagne). ${r.w || ''}`); });
}, solve, 'On compare de gauche à droite, la plus petite valeur gagne, et on s\'arrête au premier écart.');

// ================================================================ 6. duel de passerelles
/* rounds = [{ proto: 'HSRP' | 'VRRP', m: [{ n, ip, prio, pre }], act: index ou null, ev, w }] : prio et présence APRÈS l'événement */
const ip = s => X.ip2n(s);
function duel(r) {
  const up = r.m.filter(m => !m.down), best = l => l.slice().sort((a, b) => b.prio - a.prio || ip(b.ip) - ip(a.ip))[0], cur = r.act != null && !r.m[r.act].down ? r.m[r.act] : null;
  if (!cur) return r.m.indexOf(best(up)); const ch = up.filter(m => m !== cur && m.pre && m.prio > cur.prio); return r.m.indexOf(ch.length ? best(ch) : cur);
}
W.evsDuel = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const g = duel(r), role = r.proto === 'VRRP' ? 'Master' : 'Active';
  b.innerHTML = `<div class="evs-g"><p>${r.ev}</p><div class="evs-cards">${r.m.map((m, i) => `<div class="evs-card ${m.down ? 'off' : ''}"><b>${esc(m.n)}</b>${r.act === i ? `<em>${role} jusqu'ici</em>` : ''}<span>adresse ${m.ip}</span><span>priorité ${m.prio}${m.was ? ` <s>${m.was}</s>` : ''}</span><span>${m.pre ? 'préemption active' : 'pas de préemption'}</span>${m.down ? '<span>hors service</span>' : ''}</div>`).join('')}</div><p>Qui est <b>${role}</b> une fois le calme revenu ?</p></div>`;
  const ch = choices($(b, '.evs-g'), r.m.map(m => esc(m.n)), i => { ch.good(g); done(i === g, r.w); });
}, solve, 'Applique les règles d\'élection : priorité, puis adresse IP, et la préemption seulement si quelqu\'un tient déjà la place.');

// ================================================================ 7. régler les minuteurs
W.evsTimer = (el, o = {}, solve = () => {}) => {
  const V = o.v3, G0 = o.goals; let k = 0; const adv0 = V ? 1000 : 3000;
  el.innerHTML = `<div class="evs-g"><p class="evs-task" aria-live="polite"></p><label class="evs-sl"><span>${V ? 'Annonces (timers advertise)' : 'Hello'}</span><input type="range" class="a" min="${V ? 100 : 200}" max="${V ? 3000 : 10000}" step="${V ? 100 : 100}" value="${adv0}"><output></output></label>${V ? '<label class="evs-sl"><span>Priorité du Backup</span><input type="range" class="b" min="1" max="254" step="1" value="100"><output></output></label>' : '<label class="evs-sl"><span>Hold</span><input type="range" class="b" min="500" max="30000" step="100" value="10000"><output></output></label>'}<div class="evs-bar"><i></i><span></span></div><p class="evs-info"></p><div class="gfb"></div></div>`;
  const a = $(el, '.a'), b = $(el, '.b'), out = el.querySelectorAll('output'), ms = x => x >= 1000 ? (x / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 }) + ' s' : Math.round(x) + ' ms';
  const val = () => { const x = +a.value, y = +b.value; return V ? { adv: x, prio: y, t: 3 * x + (256 - y) / 256 * x } : { adv: x, hold: y, t: y }; };
  const draw = () => { const v = val(); out[0].textContent = ms(v.adv); out[1].textContent = V ? v.prio : ms(v.hold); $(el, '.evs-bar i').style.width = Math.min(100, v.t / (V ? 12000 : 30000) * 100) + '%'; $(el, '.evs-bar span').textContent = 'silence avant bascule : ' + ms(v.t); $(el, '.evs-info').innerHTML = V ? `Master Down = 3 × ${ms(v.adv)} + (256 − ${v.prio}) / 256 × ${ms(v.adv)} = <b>${ms(v.t)}</b>` : v.hold < 3 * v.adv ? '<b>Attention :</b> moins de trois Hello dans un Hold. Un seul paquet perdu peut provoquer une bascule.' : `Il faut perdre ${Math.floor(v.hold / v.adv)} Hello de suite pour basculer.`; $(el, '.evs-task').innerHTML = k < G0.length ? `<b>Défi ${k + 1} sur ${G0.length}.</b> ${G0[k].t}` : '<b>Réglages maîtrisés.</b>'; };
  const chk = () => { if (k < G0.length && G0[k].c(val())) { const f = $(el, '.gfb'); f.className = 'gfb ok'; f.innerHTML = `<b>Oui.</b> ${G0[k].w}`; k++; if (k === G0.length) solve(); } draw(); };
  a.addEventListener('input', draw); b.addEventListener('input', draw); a.addEventListener('change', chk); b.addEventListener('change', chk); draw();
};
X.duel = duel;
})(typeof window !== 'undefined' ? window : globalThis);

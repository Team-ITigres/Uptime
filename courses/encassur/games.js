/* Uptime — cours ENCASSUR : mini-jeux. Terminal guidé, topologie vivante, lecture de sorties, atelier NetFlow et atelier
   SPAN utilisent le vrai simulateur du cours (G.ASR) : les réponses sont calculées, jamais recopiées. */
(function (G) {
'use strict';
const X = G.ASR, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES, C = X.K;
const $ = (r, s) => r.querySelector(s);

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {};
const ports = l => l.map(p => C.ACC(...p)).join('\n');
// siège – opérateur A – stade ; o.sw, o.rt, o.op, o.st : configuration ajoutée à chaque équipement
NET.wan = (o = {}) => ({ devs: ['sw-coeur01', 'rt-siege01', 'op-a', 'rt-stade01'], age: o.age, hosts: { 'pc-thomas': C.H.thomas, mon01: C.H.mon, 'srv-stade01': C.H.stade }, links: [['pc-thomas', 'sw-coeur01:Gi1/0/1'], ['mon01', 'sw-coeur01:Gi1/0/2'], C.CR, ...C.WANA, ['rt-stade01:Gi0/0/1', 'srv-stade01']], traffic: o.traffic || [], run: o.run, intro: o.intro,
  cfg: { 'sw-coeur01': C.COEUR(ports([[1, 10, 'pc-thomas'], [2, 20, 'mon01']]), o.sw), 'op-a': C.OPA(o.op), 'rt-siege01': C.SIEGE('ip route 10.40.0.0 255.255.0.0 172.16.1.2\nip route 172.16.1.4 255.255.255.252 172.16.1.2\n' + (o.rt || '')), 'rt-stade01': C.STADE('ip route 172.16.1.0 255.255.255.252 172.16.1.5\n' + (o.back === false ? 'ip route 10.10.20.0 255.255.255.0 172.16.1.5\n' : 'ip route 10.10.0.0 255.255.0.0 172.16.1.5\n') + (o.st || '')) } });
// deux opérateurs, pour IP SLA
NET.dual = (o = {}) => { const n = NET.wan(); n.devs.push('op-b'); n.links.push(['rt-siege01:Gi0/0/2', 'op-b:Gi0/0/0', { delay: 9 }], ['op-b:Gi0/0/1', 'rt-stade01:Gi0/0/2', { delay: 9 }]); n.cfg['op-b'] = C.OPB; n.cfg['rt-siege01'] = C.SIEGE(`${C.L3('Gi0/0/2', '172.16.2.1', C.P30, 'WAN operateur B')}\nip route 172.16.1.4 255.255.255.252 172.16.1.2\n${o.rt || ''}`); n.cfg['rt-stade01'] = C.STADE(`${C.L3('Gi0/0/2', '172.16.2.6', C.P30, 'WAN operateur B')}\nip route 172.16.1.0 255.255.255.252 172.16.1.5\nip sla responder\n${o.st || ''}`); return n; };
NET.slaCfg = (target, src, pin) => `ip sla 10\n icmp-echo ${target} source-interface ${src}\n  frequency 10\nip sla schedule 10 life forever start-time now\ntrack 10 ip sla 10 reachability\n${pin ? `ip route ${pin} 255.255.255.255 172.16.1.2\n` : ''}ip route 10.40.0.0 255.255.0.0 172.16.1.2 track 10\nip route 10.40.0.0 255.255.0.0 172.16.2.2 10`;
NET.slaSt = 'ip route 10.10.255.1 255.255.255.255 172.16.1.5\nip sla 10\n icmp-echo 10.10.255.1 source-interface Gi0/0/0\n  frequency 10\nip sla schedule 10 life forever start-time now\ntrack 10 ip sla 10 reachability\nip route 10.10.0.0 255.255.0.0 172.16.1.5 track 10\nip route 10.10.0.0 255.255.0.0 172.16.2.5 10';
const FLUX = [{ from: 'pc-thomas', to: 'srv-stade01', dp: 443, sp: 51001, pps: 20, len: 200, back: [30, 1100] }, { from: 'pc-thomas', to: 'srv-stade01', dp: 443, sp: 51002, pps: 12, len: 220, back: [20, 1000] }, { from: 'pc-thomas', to: 'srv-stade01', dp: 445, sp: 51003, pps: 60, len: 1400, back: [20, 60] }, { from: 'mon01', to: 'srv-stade01', pr: 'icmp', pps: 1, len: 84, back: [1, 84] }, { from: 'mon01', to: 'srv-stade01', dp: 443, sp: 52001, pps: 2, len: 120, back: [2, 300] }];
NET.fnf = (rt = '', o = {}) => NET.wan(Object.assign({ rt, traffic: FLUX, age: 3700 }, o));
NET.fnfCfg = (o = {}) => `flow record FR-AURORA\n match ipv4 source address\n match ipv4 destination address\n match ipv4 protocol\n match transport source-port\n match transport destination-port\n match interface input\n collect interface output\n collect counter bytes long\n collect counter packets long\nflow exporter FE-MON01\n destination ${o.dst || '10.10.20.50'}\n source Loopback0\n transport udp ${o.port || 2055}\nflow monitor FM-AURORA\n record FR-AURORA\n exporter FE-MON01\n cache timeout active ${o.act || 60}\ninterface Gi0/0/1\n ip flow monitor FM-AURORA input`;
// un étage d'accès et la sonde ids01, pour SPAN
NET.span = (cf = '', o = {}) => ({ devs: ['sw-acces07', 'sw-coeur01'], hosts: { 'pc-compta01': C.H.compta, 'pc-thomas': C.H.thomas, web01: C.H.web, ids01: C.H.ids },
  links: [['pc-compta01', 'sw-acces07:Gi1/0/3'], ['pc-thomas', 'sw-acces07:Gi1/0/4'], ['sw-acces07:Te1/1/1', 'sw-coeur01:Te1/1/2'], ['web01', 'sw-coeur01:Gi1/0/2'], ['ids01', 'sw-coeur01:Gi1/0/7'], ['ids01:eth1', 'sw-coeur01:Gi1/0/8']],
  traffic: [{ from: 'pc-compta01', to: 'web01', dp: 443, pps: 60, len: 300, back: [75, 1100] }, { from: 'pc-thomas', to: 'web01', dp: 443, pps: 25, len: 280, back: [30, 1000] }, { from: 'pc-compta01', to: 'pc-thomas', dp: 445, pps: 40, len: 900, back: [30, 120] }, { from: 'ids01', to: 'web01', dp: 22, pps: 3, len: 90, back: [3, 120] }],
  cfg: { 'sw-acces07': `hostname sw-acces07\nvlan 10\n name UTILISATEURS\n${o.v900 ? 'vlan 900\n name RSPAN\n remote-span\n' : ''}${C.ACC(3, 10, 'pc-compta01')}\n${C.ACC(4, 10, 'pc-thomas')}\ninterface Te1/1/1\n switchport mode trunk\n switchport trunk allowed vlan 10,20${o.v900 ? ',900' : ''}\n${o.acc || ''}`,
    'sw-coeur01': `hostname sw-coeur01\nvlan 10\n name UTILISATEURS\nvlan 20\n name SERVEURS\n${o.v900 ? 'vlan 900\n name RSPAN\n remote-span\n' : ''}${C.SVI(10)}\n${C.SVI(20)}\n${C.ACC(2, 20, 'web01')}\n${C.ACC(7, 20, 'ids01, administration')}\ninterface Te1/1/2\n switchport mode trunk\n switchport trunk allowed vlan 10,20${o.v900 ? ',900' : ''}\n${cf}` } });
NET.ospf = (x = '', run) => ({ devs: ['rt-siege01', 'rt-stade01', 'sw-coeur01'], hosts: { mon01: C.H.mon }, run, links: [['mon01', 'sw-coeur01:Gi1/0/2'], C.CR, ['rt-siege01:Gi0/0/0', 'rt-stade01:Gi0/0/0', { delay: 2 }]], cfg: Object.fromEntries([['sw-coeur01', '10.10.255.11', `vlan 20\n${C.SVI(20)}\n${C.ACC(2, 20, 'mon01')}\n${C.L3('Te1/1/1', '10.10.254.1', C.P30)}`], ['rt-siege01', '10.10.255.1', `${C.L3('Gi0/0/1', '10.10.254.2', C.P30)}\n${C.L3('Gi0/0/0', '172.16.9.1', C.P30)}`], ['rt-stade01', '10.40.255.1', `${C.L3('Gi0/0/0', '172.16.9.2', C.P30)}\n${x}`]].map(([n, lo, c]) => [n, `hostname ${n}\ninterface Loopback0\n ip address ${lo} ${C.HOST}\n${c}\nrouter ospf 1\n network 0.0.0.0 255.255.255.255 area 0\nntp server 10.10.20.50`])) });
const POS = X.POS = {
  wan: { 'pc-thomas': [70, 75], mon01: [70, 245], 'sw-coeur01': [210, 160], 'rt-siege01': [360, 160], 'op-a': [490, 160], 'rt-stade01': [610, 160], 'srv-stade01': [705, 75] },
  dual: { 'pc-thomas': [70, 165], 'sw-coeur01': [190, 165], 'rt-siege01': [330, 165], 'op-a': [470, 70], 'op-b': [470, 265], 'rt-stade01': [610, 165], 'srv-stade01': [710, 165] },
  span: { 'pc-compta01': [80, 80], 'pc-thomas': [80, 245], 'sw-acces07': [260, 160], 'sw-coeur01': [470, 160], web01: [470, 45], ids01: [670, 160] } };
const mk = (net, view) => E.createLab({ id: 'encassur-jeu', view: view || '', net });
// sortie réelle d'une commande sur un réseau miniature ; pre = commandes jouées avant
X.sortie = (net, dev, cmd, pre) => { const L = mk(net), S = E.session(L, dev); if (S.kind === 'ios') E.exec(S, 'enable'); (pre || []).forEach(c => E.exec(S, c)); const r = E.exec(S, cmd).out || ''; return (r + '\n' + L.R[dev].out.splice(0).join('\n')).replace(/^\n+|\n+$/g, ''); };

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.easIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (o.priv !== false && X.isDev(L.D[n])) E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="eas-g"><div class="eas-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="eas-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="eas-term"><pre class="eas-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="eas-line"><span class="eas-pr"></span><input type="text" class="eas-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="eas-row"><button type="button" class="btn ghost eas-hint">Montre-moi la commande</button><span class="eas-steps"></span></div></div>`;
  const scr = $(el, '.eas-scr'), inp = $(el, '.eas-in'), pr = $(el, '.eas-pr'), task = $(el, '.eas-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S); el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.eas-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.eas-hint').hidden = done;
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
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.eas-hint')) { const s = o.steps[k]; if (s.dev && devs.includes(s.dev)) cur = s.dev; draw(); inp.value = s.sol; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.eas = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.easLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="eas-g"><p>${r.p}</p><div class="eas-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="eas-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="eas-ln" data-i="${i}">${esc(x)}</button>` : '<div class="eas-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('eas-good'); }); if (i !== good) t.classList.add('eas-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. topologie vivante : provoque des pannes, observe
/* opts = { net, view, pos, seg, acts: [{ t, off, on(L), undo(L) }], goals: [{ t, c(L, A) }], info(L, A) } */
W.easPanne = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net(), o.view), A = E.api, st = o.acts.map(() => false); let k = 0; const lab = { pos: o.pos, seg: o.seg, view: o.view, routers: {} };
  el.innerHTML = `<div class="eas-g"><p class="eas-task" aria-live="polite"></p><div class="eas-topo"><svg viewBox="0 0 760 340" class="tsvg" role="img" aria-label="Topologie"></svg></div><p class="eas-info" aria-live="polite"></p><div class="eas-row eas-acts">${o.acts.map((a, i) => `<button type="button" class="btn ghost" data-i="${i}" aria-pressed="false">${a.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const draw = () => { E.drawTopo($(el, 'svg'), lab, L, null, G.ROUTER_SVG, esc); $(el, '.eas-info').innerHTML = o.info(L, A); el.querySelectorAll('[data-i]').forEach((b, i) => { b.setAttribute('aria-pressed', st[i]); b.classList.toggle('eas-on', st[i]); b.innerHTML = st[i] ? o.acts[i].off : o.acts[i].t; }); $(el, '.eas-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à jouer avec le réseau, ou passe à la suite.'; };
  const fb = (ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; st[i] = !st[i]; (st[i] ? o.acts[i].on : o.acts[i].undo)(L); L.t += 65; X.compute(L); if (k < o.goals.length && o.goals[k].c(L, A)) { fb(true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(); });
  draw(); fb(true, o.intro || 'Utilise les boutons, observe la topologie.');
};

// ================================================================ 4. atelier NetFlow : choisir les clés
const KEYS = [['ipv4 source address', 'adresse source'], ['ipv4 destination address', 'adresse destination'], ['ipv4 protocol', 'protocole'], ['transport source-port', 'port source'], ['transport destination-port', 'port destination'], ['interface input', 'interface d\'entrée']];
W.easCles = (el, o = {}, solve = () => {}) => {
  const L = mk(NET.fnf(`flow record R\n match ipv4 protocol\n collect counter bytes long\n collect counter packets long\nflow monitor M\n record R\ninterface Gi0/0/1\n ip flow monitor M input\ninterface Gi0/0/0\n ip flow monitor M input`)), d = L.D['rt-siege01'], r = d.fnf.rec.R; let k = 0;
  el.innerHTML = `<div class="eas-g"><p class="eas-task" aria-live="polite"></p><div class="eas-row" role="group" aria-label="Champs clés">${KEYS.map(([f, t], i) => `<button type="button" class="btn ghost eas-key" data-i="${i}" aria-pressed="false">match ${f.replace(/^ipv4 |^transport /, '')}<small>${t}</small></button>`).join('')}</div><p class="eas-info" aria-live="polite"></p><div class="eas-scrx"><table class="eas-tab"></table></div><div class="gfb"></div></div>`;
  const draw = () => {
    const e = X.cacheOf(L, d, 'M').sort((a, b) => b.b - a.b), F = KEYS.filter(([f]) => r.match.includes(f)); el.querySelectorAll('[data-i]').forEach(b => { const on = r.match.includes(KEYS[b.dataset.i][0]); b.classList.toggle('eas-on', on); b.setAttribute('aria-pressed', on); });
    $(el, '.eas-info').innerHTML = r.match.length ? `Les mêmes paquets donnent <b>${e.length} flux</b> dans le cache.` : 'Aucune clé : IOS XE refuse un record sans <code>match</code>.'; $(el, '.eas-tab').innerHTML = !r.match.length ? '' : `<thead><tr>${F.map(x => `<th>${x[1]}</th>`).join('')}<th>octets</th><th>paquets</th></tr></thead><tbody>${e.map(x => `<tr>${F.map(([f]) => `<td>${x.v[f]}</td>`).join('')}<td>${x.b.toLocaleString('fr-FR')}</td><td>${x.p.toLocaleString('fr-FR')}</td></tr>`).join('')}</tbody>`;
    $(el, '.eas-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Clés maîtrisées.</b> Continue à essayer, ou passe à la suite.'; return e;
  };
  el.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b) return; const f = KEYS[b.dataset.i][0]; r.match = r.match.includes(f) ? r.match.filter(x => x !== f) : KEYS.map(x => x[0]).filter(x => x === f || r.match.includes(x)); const e = draw(); if (k < o.goals.length && r.match.length && o.goals[k].c(e, r.match)) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); draw(); } }); draw();
};

// ================================================================ 5. atelier SPAN : que reçoit la sonde ?
const SRC = [['if:Gi1/0/2', 'port de web01 (Gi1/0/2)'], ['if:Te1/1/2', 'trunk vers sw-acces07 (Te1/1/2)'], ['vlan:20', 'VLAN 20 entier'], ['vlan:10', 'VLAN 10 entier']], DIR = [['both', 'both'], ['rx', 'rx'], ['tx', 'tx']], FLT = [['', 'aucun filtre'], ['10', 'filter vlan 10'], ['20', 'filter vlan 20']];
W.easCopie = (el, o = {}, solve = () => {}) => {
  const L = mk(NET.span()), d = L.D['sw-coeur01'], st = { s: 0, d: 0, f: 0 }; let k = 0; const sel = (n, l, t) => `<label class="eas-pick"><span>${t}</span><select data-n="${n}">${l.map((x, i) => `<option value="${i}">${x[1]}</option>`).join('')}</select></label>`;
  el.innerHTML = `<div class="eas-g"><p class="eas-task" aria-live="polite"></p><div class="eas-picks">${sel('s', SRC, 'Source')}${sel('d', DIR, 'Sens')}${sel('f', FLT, 'Filtre')}</div><pre class="eas-cfg"></pre><p class="eas-info" aria-live="polite"></p><div class="eas-scrx"><table class="eas-tab"></table></div><div class="gfb"></div></div>`;
  const draw = () => {
    const [kd, v] = SRC[st.s][0].split(':'), dir = DIR[st.d][0], trunk = v === 'Te1/1/2', fl = trunk ? FLT[st.f][0] : ''; $(el, '[data-n=f]').disabled = !trunk; d.span = { 1: { type: 'local', src: [{ k: kd, v: kd === 'if' ? v : +v, dir }], dst: { ifs: [{ i: 'Gi1/0/8', enc: true }] }, filter: fl ? [+fl] : [], shut: false, er: {} } };
    const c = X.captures(L).filter(x => x.i === 'eth1'); $(el, '.eas-cfg').textContent = `monitor session 1 source ${kd === 'if' ? 'interface ' + v : 'vlan ' + v} ${dir}\n${fl ? `monitor session 1 filter vlan ${fl}\n` : ''}monitor session 1 destination interface Gi1/0/8`; const nm = i => Object.values(L.D).find(h => h.ip === i).name;
    $(el, '.eas-info').innerHTML = `La sonde reçoit <b>${c.length} flux</b>${c.some(x => x.n > 1) ? ', dont certains <b>en double</b>' : ''}.`; $(el, '.eas-tab').innerHTML = `<thead><tr><th>de</th><th>vers</th><th>port</th><th>VLAN vu</th><th>copies par paquet</th></tr></thead><tbody>${c.map(x => `<tr><td>${nm(x.t.w.p.s)}</td><td>${nm(x.t.w.p.d)}</td><td>${Math.min(x.t.w.p.sp, x.t.w.p.dp)}</td><td>${x.v || '-'}</td><td>${x.n}</td></tr>`).join('')}</tbody>`;
    $(el, '.eas-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Sonde bien placée.</b> Continue à essayer, ou passe à la suite.'; return c.map(x => ({ s: nm(x.t.w.p.s), d: nm(x.t.w.p.d), v: x.v, n: x.n }));
  };
  el.addEventListener('change', ev => { const s = ev.target.closest('[data-n]'); if (!s) return; st[s.dataset.n] = +s.value; const c = draw(); if (k < o.goals.length && o.goals[k].c(c, { src: SRC[st.s][0], dir: DIR[st.d][0] })) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); draw(); } }); draw();
};

// ================================================================ 6. seuils syslog : une réglette par destination
const MSG = [[0, '%PLATFORM-0-…', 'système inutilisable'], [2, '%PLATFORM-2-PEM_FAULT', 'alimentation en défaut'], [3, '%LINK-3-UPDOWN', 'une interface tombe'], [4, '%SPANTREE-4-…', 'avertissement'], [5, '%SYS-5-CONFIG_I', 'configuration modifiée'], [6, '%SEC-6-IPACCESSLOGP', 'paquet journalisé par une liste d\'accès'], [7, 'OSPF-1 HELLO Gi0/0/0: …', 'ligne de debug']];
W.easSeuil = (el, o = {}, solve = () => {}) => {
  const D = [['console', 'logging console', 7], ['tampon', 'logging buffered', 7], ['mon01', 'logging trap', 6]], v = D.map(x => x[2]); let k = 0;
  el.innerHTML = `<div class="eas-g"><p class="eas-task" aria-live="polite"></p>${D.map((x, i) => `<label class="eas-sl"><span>${x[1]}</span><input type="range" min="0" max="7" step="1" value="${v[i]}" data-i="${i}" aria-label="Seuil de ${x[0]}"><output></output></label>`).join('')}<div class="eas-scrx"><table class="eas-tab"></table></div><div class="gfb"></div></div>`; const out = el.querySelectorAll('output');
  const draw = () => { v.forEach((n, i) => { out[i].textContent = `${n} ${X.LVL[n]}`; }); $(el, '.eas-tab').innerHTML = `<thead><tr><th>Message</th><th>Sens</th>${D.map(x => `<th>${x[0]}</th>`).join('')}</tr></thead><tbody>${MSG.map(m => `<tr><td>${esc(m[1])}</td><td>${m[2]}</td>${v.map(n => `<td class="${m[0] <= n ? 'eas-yes' : 'eas-non'}">${m[0] <= n ? 'reçu' : 'non'}</td>`).join('')}</tr>`).join('')}</tbody>`; $(el, '.eas-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Seuils maîtrisés.</b>'; };
  el.addEventListener('input', e => { const s = e.target.closest('[data-i]'); if (s) { v[s.dataset.i] = +s.value; draw(); } });
  el.addEventListener('change', () => { if (k < o.goals.length && o.goals[k].c(v)) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); draw(); } }); draw();
};

// ================================================================ 7. minuteurs d'une sonde : combien de temps avant la bascule ?
W.easDelai = (el, o = {}, solve = () => {}) => {
  const D = [['frequency (s)', 1, 120, 1, 60], ['timeout (ms)', 500, 10000, 500, 5000], ['delay down (s)', 0, 60, 1, 0], ['delay up (s)', 0, 180, 5, 0]], v = D.map(x => x[4]); let k = 0;
  el.innerHTML = `<div class="eas-g"><p class="eas-task" aria-live="polite"></p>${D.map((x, i) => `<label class="eas-sl"><span>${x[0]}</span><input type="range" min="${x[1]}" max="${x[2]}" step="${x[3]}" value="${x[4]}" data-i="${i}"><output></output></label>`).join('')}<div class="eas-bar"><i></i><span></span></div><p class="eas-info"></p><div class="gfb"></div></div>`; const out = el.querySelectorAll('output'), val = () => ({ f: v[0], t: v[1] / 1000, dn: v[2], up: v[3], max: v[0] + v[1] / 1000 + v[2], bad: v[1] / 1000 > v[0] });
  const draw = () => { const x = val(); v.forEach((n, i) => { out[i].textContent = n; }); $(el, '.eas-bar i').style.width = Math.min(100, x.max / 190 * 100) + '%'; $(el, '.eas-bar span').textContent = `bascule au pire après ${x.max.toLocaleString('fr-FR')} s`; $(el, '.eas-info').innerHTML = x.bad ? '<b>Refusé par IOS XE :</b> le timeout doit rester inférieur ou égal à la fréquence.' : `Au pire : ${x.f} s avant la sonde suivante, ${x.t.toLocaleString('fr-FR')} s d'attente, ${x.dn} s de confirmation. Une microcoupure de 3 s ${x.dn >= x.f + x.t ? 'est ignorée' : 'peut provoquer une bascule'}. Retour après ${x.up} s de stabilité.`; $(el, '.eas-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Minuteurs maîtrisés.</b>'; };
  el.addEventListener('input', e => { const s = e.target.closest('[data-i]'); if (s) { v[s.dataset.i] = +s.value; draw(); } });
  el.addEventListener('change', () => { const x = val(); if (!x.bad && k < o.goals.length && o.goals[k].c(x)) { const g = $(el, '.gfb'); g.className = 'gfb ok'; g.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); draw(); } }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

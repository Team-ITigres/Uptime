/* Uptime — cours ENACTRL : mini-jeux. Terminal guidé, lecture de sorties, chaîne AAA à manipuler, enquête, tri du trafic par
   classe et réglage d'un débit utilisent le vrai simulateur du cours (G.ECT) : les verdicts AAA, les secondes d'attente, les
   classes et les voisins perdus sont calculés, jamais recopiés. */
(function (G) {
'use strict';
const X = G.ECT, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES, LB = X.LAB;
const $ = (r, s) => r.querySelector(s);
const okFb = (el, ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {}, PW = X.PW, KEY = X.KEY, RKEY = X.RKEY, M24 = '255.255.255.0', M30 = '255.255.255.252';
const line = cfg => /line vty/.test(cfg) ? '' : 'line vty 0 15\n transport input ssh\n';
/* rt-siege01, adm-ql01, pc-thomas et les serveurs demandés : o = { tac2, rad, down: [...], busy, local, clients, init } */
NET.aaa = (cfg = '', o = {}) => ({ devs: ['rt-siege01'],
  hosts: Object.assign({ 'adm-ql01': LB.ADM, 'pc-thomas': LB.THO, 'srv-tac01': LB.SRVT('10.10.20.49', o.clients || { '10.10.255.11': KEY }, { down: (o.down || []).includes('srv-tac01') }) }, o.tac2 ? { 'srv-tac02': LB.SRVT('10.10.20.50', { '10.10.255.11': KEY }) } : {}, o.rad ? { 'srv-rad01': LB.SRVR({ '10.10.255.11': RKEY }) } : {}),
  segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }, { id: 'V10', kind: 'lan', ends: ['pc-thomas', 'rt-siege01:Gi0/0/3'] }, { id: 'V20', kind: 'lan', ends: ['srv-tac01'].concat(o.tac2 ? ['srv-tac02'] : [], o.rad ? ['srv-rad01'] : [], ['rt-siege01:Gi0/0/2']) }],
  busy: o.busy ? { 'rt-siege01': [0, 1, 2, 3, 4].map(v => ({ v, u: 'sauve', from: '10.10.20.31', idle: '00:01:12' })) } : {}, init: o.init,
  cfg: { 'rt-siege01': `${LB.head('rt-siege01', '10.10.255.11')}interface Gi0/0/1\n ip address 10.10.99.1 ${M24}\n no shutdown\ninterface Gi0/0/2\n ip address 10.10.20.1 ${M24}\n no shutdown\ninterface Gi0/0/3\n ip address 10.10.10.1 ${M24}\n no shutdown\n${cfg}\n${line(cfg)}` } });
NET.TAC = LB.TAC1; NET.CONS = LB.CONS;
NET.RAD = (port = '1812 acct-port 1813', key = RKEY) => `aaa new-model\nradius server RAD01\n address ipv4 10.10.20.22 auth-port ${port}\n key ${key}\naaa group server radius STADE-RAD\n server name RAD01\nip radius source-interface Loopback0\n`;
// listes de reconnaissance, une par famille de trafic
const REC = X.REC = { ospf: 'permit ospf any any', eigrp: 'permit eigrp any any', bgp: 'permit tcp host 203.0.113.1 any eq bgp\npermit tcp host 203.0.113.1 eq bgp any', ssh: 'permit tcp 10.10.99.0 0.0.0.255 any eq 22', https: 'permit tcp 10.10.99.0 0.0.0.255 any eq 443', snmp: 'permit udp host 10.10.20.30 any eq snmp', tacacs: 'permit tcp host 10.10.20.49 eq tacacs any', telnet: 'permit tcp any any eq telnet', icmp: 'permit icmp any any' };
/* rt-siege01 au milieu : cœur en OSPF, stade en EIGRP, opérateur en BGP, une attaque ICMP et UDP. o = { icmp, udp, bgp } débits */
NET.cp = (cfg = '', o = {}) => ({ devs: ['rt-siege01', 'sw-coeur01', 'rt-stade01', 'rt-oper01'],
  hosts: { 'adm-ql01': LB.ADM, mon01: { ip: '10.10.20.30/24', gw: '10.10.20.1' }, 'srv-tac01': LB.SRVT('10.10.20.49', { '10.10.255.11': KEY }), 'pc-inconnu': { ip: '203.0.113.6/28', gw: '203.0.113.2' } },
  segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'V20', kind: 'lan', ends: ['mon01', 'srv-tac01', 'sw-coeur01:Vl20'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/2', 'rt-stade01:Gi0/0/0'] }, { id: 'INET', kind: 'lan', ends: ['pc-inconnu', 'rt-oper01:Gi0/0/0', 'rt-siege01:Gi0/0/0'] }],
  adj: [{ pr: 'ospf', a: 'rt-siege01:Gi0/0/1', b: 'sw-coeur01:Te1/1/1' }, { pr: 'eigrp', a: 'rt-siege01:Gi0/0/2', b: 'rt-stade01:Gi0/0/0' }, { pr: 'bgp', a: 'rt-siege01:Gi0/0/0', b: 'rt-oper01:Gi0/0/0', as: [64512, 64700], pps: o.bgp || 20, sz: 400 }],
  routes: { 'rt-siege01': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.20.0/24', '10.10.254.1', 'Gi0/0/1', 'O'], ['10.10.255.21/32', '10.10.253.2', 'Gi0/0/2', 'D'], ['0.0.0.0/0', '203.0.113.1', 'Gi0/0/0', 'B']], 'sw-coeur01': [['10.10.255.11/32', '10.10.254.2', 'Te1/1/1', 'O']], 'rt-stade01': [['10.10.0.0/16', '10.10.253.1', 'Gi0/0/0', 'D']] },
  traffic: [{ n: 'icmp', bad: true, d: 'rt-siege01', i: 'Gi0/0/0', pr: 'icmp', s: '203.0.113.6', dst: '203.0.113.2', pps: o.icmp == null ? 9000 : o.icmp, sz: 1000 }, { n: 'udp', bad: true, d: 'rt-siege01', i: 'Gi0/0/0', pr: 'udp', s: '203.0.113.6', dst: '203.0.113.2', sp: 4444, dp: 9999, pps: o.udp == null ? 4000 : o.udp, sz: 200 },
    { n: 'ssh', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51000, dp: 22, pps: 30, sz: 120 }, { n: 'https', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51100, dp: 443, pps: 15, sz: 300 }, { n: 'snmp', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'udp', s: '10.10.20.30', dst: '10.10.255.11', sp: 40100, dp: 161, pps: 20, sz: 150 }, { n: 'tacacs', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.20.49', dst: '10.10.255.11', sp: 49, dp: 52000, ack: true, pps: 2, sz: 120 }, { n: 'telnet', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51300, dp: 23, pps: 3, sz: 60 }],
  cfg: { 'rt-siege01': `${LB.head('rt-siege01', '10.10.255.11')}interface Gi0/0/0\n ip address 203.0.113.2 255.255.255.240\n no shutdown\ninterface Gi0/0/1\n ip address 10.10.254.2 ${M30}\n no shutdown\ninterface Gi0/0/2\n ip address 10.10.253.1 ${M30}\n no shutdown\nsnmp-server community Aurora-RO ro\nip http secure-server\nline vty 0 15\n login local\n transport input telnet ssh\n${cfg}`, 'sw-coeur01': LB.COEUR(), 'rt-stade01': `hostname rt-stade01\ninterface Lo0\n ip address 10.10.255.21 255.255.255.255\ninterface Gi0/0/0\n ip address 10.10.253.2 ${M30}\n no shutdown`, 'rt-oper01': 'hostname rt-oper01\ninterface Gi0/0/0\n ip address 203.0.113.1 255.255.255.240\n no shutdown' } });
// politique en une ligne par classe : cp([['CM-ROUTAGE', ['ospf', 'bgp'], 512000, 'transmit'], ['class-default', null, 32000, 'drop']])
const cp = X.cp = cl => cl.filter(c => c[1]).map(([c, r]) => `ip access-list extended ${c.replace('CM-', 'CP-')}\n${r.map(x => REC[x] || x).join('\n')}\n`).join('') + LB.pol(cl.map(([c, , ...z]) => [c, c.replace('CM-', 'CP-'), ...z]));
const mk = (net, view) => E.createLab({ id: 'enactrl-jeu', view: view || '', net });
// sortie réelle de commandes sur un réseau miniature : la dernière est rendue, messages du journal compris si o.log
X.sortie = (net, dev, cmd, before = [], log) => { const L = mk(net), S = E.session(L, dev); if (X.isDev(L.D[dev])) Object.assign(S, { mode: 'priv', priv: 15 }); before.forEach(c => (typeof c === 'function' ? c(L) : E.exec(S, c))); X.compute(L); L.R[dev].out.length = 0; const o = E.exec(S, cmd).out || ''; return [log ? '' : o, ...(log ? L.R[dev].out : [])].join('\n').replace(/^\n+|\n+$/g, ''); };

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.ectIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false, hk = -1, hn = 0;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (X.isDev(L.D[n])) { if (o.priv !== false) Object.assign(T[n].S, { mode: 'priv', priv: 15 }); } else T[n].buf = `${n}, poste Debian simulé. « help » liste les outils.\n`; });
  el.innerHTML = `<div class="ect-g"><div class="ect-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="ect-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="ect-term"><pre class="ect-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="ect-line"><span class="ect-pr"></span><input type="text" class="ect-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="ect-row"><button type="button" class="btn ghost ect-hint">Montre-moi la commande</button><span class="ect-steps"></span></div></div>`;
  const scr = $(el, '.ect-scr'), inp = $(el, '.ect-in'), pr = $(el, '.ect-pr'), task = $(el, '.ect-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = (t.ask || E.prompt(t.S)).split('\n').pop(); inp.type = t.sec ? 'password' : 'text'; el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.ect-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.ect-hint').hidden = done;
    task.innerHTML = done ? `<b>Bravo.</b> ${o.end || 'Tu peux continuer à explorer ce terminal, ou passer à la suite.'}` : `${o.steps[k].dev && devs.length > 1 ? `<b>${o.steps[k].dev}</b> · ` : ''}${o.steps[k].t}`;
  };
  const run = cmd => {
    const t = T[cur], p = t.ask || E.prompt(t.S); t.buf += p + (t.sec ? '' : cmd) + '\n'; if (cmd.trim() && !t.sec) t.h.push(cmd); t.p = -1; const r = E.exec(t.S, cmd) || {}; t.ask = r.ask || null; t.sec = !!r.secret; if (r.clear) t.buf = ''; if (r.out) t.buf += r.out.replace(/\n+$/, '') + '\n';
    const a = (L.R[cur] && L.R[cur].out.splice(0)) || []; if (a.length) t.buf += a.join('\n') + '\n'; for (const n of devs) if (n !== cur && L.R[n]) L.R[n].out.length = 0;
    const last = { dev: cur, cmd: cmd.trim(), out: r.out || '', ok: !/^% (?!The|Gen)|^%[A-Z][a-z]|\^\n/m.test(r.out || '') };
    while (!done && k < o.steps.length) { const s = o.steps[k]; let y = false; try { y = !!s.c(L, E.api, last); } catch (e) { y = false; } if (!y) break; k++; if (k < o.steps.length && o.steps[k].dev && o.steps[k].dev !== cur && devs.includes(o.steps[k].dev)) { cur = o.steps[k].dev; break; } if (o.steps[k] && !o.steps[k].state) break; }
    if (k >= o.steps.length && !done) { done = true; solve(); } draw();
  };
  inp.addEventListener('keydown', e => {
    const t = T[cur]; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; run(v); } else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); const c = E.complete(t.S, inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && !t.S.noHelpKey && !t.sec) { e.preventDefault(); t.buf += (t.ask || E.prompt(t.S)) + inp.value + '?\n' + E.help(t.S, inp.value) + '\n'; draw(); } else if (e.key === 'ArrowUp' && t.h.length) { e.preventDefault(); t.p = t.p < 0 ? t.h.length - 1 : Math.max(0, t.p - 1); inp.value = t.h[t.p]; }
  });
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.ect-hint')) { const s = o.steps[k], q = String(s.sol).split('\n'); if (s.dev && devs.includes(s.dev)) cur = s.dev; if (hk !== k) { hk = k; hn = 0; } draw(); inp.value = q[hn++ % q.length]; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.ect = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.ectLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="ect-g"><p>${r.p}</p><div class="ect-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="ect-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="ect-ln" data-i="${i}">${esc(x)}</button>` : '<div class="ect-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('ect-good'); }); if (i !== good) t.classList.add('ect-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. la ligne qui classe
/* rounds = [{ p, acl: 'lignes de la liste', pk: { pr, s, d, sp, dp, ack }, w }] : quelle ligne range ce paquet dans la classe ? */
const pkTxt = k => k.pr === 'icmp' ? `icmp ${k.s} → ${k.d}${k.ty === 0 ? ' (echo-reply)' : ' (echo)'}` : k.pr === 'tcp' || k.pr === 'udp' ? `${k.pr} ${k.s}:${k.sp} → ${k.d}:${k.dp}${k.ack ? ' (ACK)' : k.pr === 'tcp' ? ' (SYN)' : ''}` : `${k.pr} ${k.s} → ${k.d}`;
W.ectAcl = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const L = mk(NET.aaa(`ip access-list extended CP-ESSAI\n${r.acl}`)), d = L.D['rt-siege01'], A = d.acl['CP-ESSAI'], e = X.aceFor(L, d, 'CP-ESSAI', { pr: r.pk.pr, s: X.ip2n(r.pk.s), d: X.ip2n(r.pk.d), sp: r.pk.sp || 0, dp: r.pk.dp || 0, ty: 8, ack: !!r.pk.ack }), gi = e ? A.ent.indexOf(e) : A.ent.length;
  b.innerHTML = `<div class="ect-g">${r.p ? `<p>${r.p}</p>` : ''}<p class="ect-pk">Paquet reçu : <code>${esc(pkTxt(r.pk))}</code></p><div class="ect-out" role="group" aria-label="Liste de la classe"><div class="ect-cmd">Extended IP access list CP-ESSAI</div>${A.ent.map((x, i) => `<button type="button" class="ect-ln" data-i="${i}">    ${x.seq} ${esc(X.aceTxt(x, A.std, true))}</button>`).join('')}<button type="button" class="ect-ln ect-imp" data-i="${A.ent.length}">    (aucune : le paquet n'est pas de cette classe)</button></div></div>`;
  b.addEventListener('click', z => { const t = z.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === gi) x.classList.add('ect-good'); }); if (i !== gi) t.classList.add('ect-picked'); done(i === gi, `${e && e.act === 'permit' ? 'Le paquet <b>appartient</b> à la classe.' : 'Le paquet <b>passe à la classe suivante</b>.'} ${r.w}`); });
}, solve, o.intro || 'Clique la ligne qui reconnaît le paquet. Dans une classe, « permit » veut dire « appartient ».');

// ================================================================ 4. la chaîne AAA, à manipuler
/* opts = { cfg, goals: [{ t, c(v), w }], who: [...] } ; v = { srv, who, line, r } où r est le résultat d'une vraie connexion simulée */
const WHO = { quentin: ['quentin, bon mot de passe du serveur', 'quentin', () => PW.q], faux: ['quentin, mauvais mot de passe', 'quentin', () => 'Faute-de-frappe'], secours: ['secours, bon mot de passe local', 'secours', () => PW.s], inconnu: ['un nom inconnu', 'zzz', () => 'rien'] };
const SRV = { ok: 'répond', mute: 'silencieux', cle: 'clé fausse' };
W.ectChaine = (el, o = {}, solve = () => {}) => {
  let k = 0; const v = { srv: 'ok', who: 'quentin', line: 'vty' }, vr = { ok: 'ect-pass', PASS: 'ect-pass', FAIL: 'ect-fail', ERROR: 'ect-err' };
  const grp = (n, t, m) => `<fieldset class="ect-fs" data-g="${n}"><legend>${t}</legend>${Object.entries(m).map(([a, x]) => `<button type="button" class="btn ghost" data-v="${a}">${Array.isArray(x) ? x[0] : x}</button>`).join('')}</fieldset>`;
  el.innerHTML = `<div class="ect-g"><p class="ect-task" aria-live="polite"></p><pre class="ect-cfg">${esc(o.cfg.trim())}</pre>${grp('srv', 'srv-tac01', SRV)}${grp('who', 'Qui se présente ?', WHO)}${grp('line', 'Par où ?', { vty: 'SSH (vty)', con: 'console' })}<div class="ect-chain" aria-live="polite"></div><div class="gfb"></div></div>`;
  const calc = () => { const L = mk(NET.aaa(NET.TAC + o.cfg)), d = L.D['rt-siege01']; if (v.srv === 'mute') L.D['srv-tac01'].down = true; if (v.srv === 'cle') d.tac.TAC01.key = 'autre'; const [, u, p] = WHO[v.who]; v.r = X.login(L, v.line === 'con' ? { d: 'rt-siege01', kind: 'con', user: u, pw: p() } : { d: 'rt-siege01', kind: 'ssh', v: 0, user: u, pw: p(), from: 'adm-ql01', src: L.D['adm-ql01'].ip }); v.n = X.loginMethods(d, v.line === 'con' ? d.con : d.vty[0], v.line === 'con' ? 'con' : 'vty'); };
  const box = (t, s, c, e) => `<div class="ect-m ${c || ''}"><small>${t}</small><b>${esc(s)}</b><em>${e || ''}</em></div>`, arr = '<i aria-hidden="true">→</i>';
  const draw = () => {
    calc(); el.querySelectorAll('[data-g]').forEach(f => f.querySelectorAll('button').forEach(b => { const on = v[f.dataset.g] === b.dataset.v; b.classList.toggle('ect-on', on); b.setAttribute('aria-pressed', on); }));
    const r = v.r, P = [box('liste suivie', v.n.n || 'aucune')].concat(r.tried.map((x, i) => box(`méthode ${i + 1}`, x.m.m === 'group' ? 'group ' + x.m.g : x.m.m, vr[x.r], x.r))); if (r.exec) P.push(box('shell (exec)', r.exec.skip ? 'non contrôlé' : r.exec.by ? (r.exec.by.m === 'group' ? 'group ' + r.exec.by.g : r.exec.by.m) : r.exec.none ? 'aucune liste' : 'aucune réponse', r.exec.ok ? 'ect-pass' : 'ect-fail', r.exec.ok ? 'niveau ' + r.priv : 'refus'));
    $(el, '.ect-chain').innerHTML = P.join(arr) + arr + box('résultat', r.ok ? `entré, niveau ${r.priv}` : r.denied ? '% Authorization failed.' : 'refusé', r.ok ? 'ect-pass' : 'ect-fail');
    $(el, '.ect-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à essayer, ou passe à la suite.';
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; v[b.closest('[data-g]').dataset.g] = b.dataset.v; draw(); if (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } });
  draw(); okFb(el, true, 'Change une condition à la fois, et regarde quelle case change de couleur.'); el.ect = { v };
};

// ================================================================ 5. enquête : choisir ses preuves, puis accuser
/* opts = { plainte, net, tests: [{ t, dev, cmd, before, log }], need, causes: [{ t, ok, w }] } */
W.ectEnquete = (el, o = {}, solve = () => {}) => {
  const seen = new Set(); let done = false; const need = o.need || 2;
  el.innerHTML = `<div class="ect-g"><p class="ect-pk">${o.plainte}</p><p class="ect-task" aria-live="polite"></p><div class="ect-row ect-tests">${o.tests.map((t, i) => `<button type="button" class="btn ghost" data-t="${i}">${t.t}</button>`).join('')}</div><div class="ect-out" tabindex="0" role="region" aria-label="Sortie de la commande" aria-live="polite"><div class="ect-cmd">Choisis une vérification.</div></div><div class="ect-ch" role="group" aria-label="Causes possibles">${o.causes.map((c, i) => `<button type="button" class="btn ect-opt" data-c="${i}" disabled>${c.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const task = () => { $(el, '.ect-task').innerHTML = done ? '<b>Affaire classée.</b>' : seen.size < need ? `Relève au moins <b>${need} preuves</b> avant d'accuser. Encore ${need - seen.size}.` : '<b>À toi de conclure</b>, ou demande une preuve de plus.'; };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]');
    if (t) { const x = o.tests[+t.dataset.t]; seen.add(x); t.classList.add('ect-on'); const out = X.sortie(o.net(), x.dev, x.cmd, x.before, x.log); $(el, '.ect-out').innerHTML = `<div class="ect-cmd">${esc(x.dev)}${X.HW[x.dev] ? '#' : ':~$ '}${esc(x.cmd)}</div><pre class="ect-pre">${esc(out)}</pre>`; if (seen.size >= need && !done) el.querySelectorAll('[data-c]').forEach(b => { if (!b.classList.contains('ect-picked')) b.disabled = false; }); task(); }
    if (c && !done) { const x = o.causes[+c.dataset.c]; if (x.ok) { done = true; c.classList.add('ect-good'); el.querySelectorAll('[data-c]').forEach(b => { b.disabled = true; }); okFb(el, true, `<b>C'est elle.</b> ${x.w}`); task(); solve(); } else { c.classList.add('ect-picked'); c.disabled = true; okFb(el, false, `<b>Non.</b> ${x.w} Cherche la sortie qui la contredit, puis accuse à nouveau.`); } }
  });
  task();
};

// ================================================================ 6. ranger chaque protocole dans une classe, sous l'attaque
const FAM = [['ospf', 'OSPF', 'OSPF sw-coeur01'], ['eigrp', 'EIGRP', 'EIGRP rt-stade01'], ['bgp', 'BGP', 'BGP rt-oper01'], ['ssh', 'SSH', 'ssh'], ['https', 'HTTPS', 'https'], ['snmp', 'SNMP', 'snmp'], ['tacacs', 'Réponses TACACS+', 'tacacs'], ['telnet', 'Telnet', 'telnet']];
const CLS = [['', 'class-default (32 kbit/s, sous l\'attaque)'], ['CM-ROUTAGE', 'CM-ROUTAGE (1 Mbit/s, rien de jeté)'], ['CM-GESTION', 'CM-GESTION (512 kbit/s)'], ['CM-INDESIRABLE', 'CM-INDESIRABLE (tout est jeté)']];
W.ectTri = (el, o = {}, solve = () => {}) => {
  let k = 0; const at = {}; FAM.forEach(f => { at[f[0]] = ''; });
  el.innerHTML = `<div class="ect-g"><p class="ect-task" aria-live="polite"></p><div class="ect-tri">${FAM.map(([id, t]) => `<label class="ect-fam" data-f="${id}"><b>${t}</b><select data-s="${id}">${CLS.map(([v, x]) => `<option value="${v}">${x}</option>`).join('')}</select><span class="ect-st"></span></label>`).join('')}</div><p class="ect-info" aria-live="polite"></p><div class="gfb"></div></div>`;
  const calc = () => { const cl = CLS.slice(1).map(([c]) => [c, FAM.filter(f => at[f[0]] === c).map(f => f[0]), ...{ 'CM-ROUTAGE': [1000000, 'transmit'], 'CM-GESTION': [512000, 'drop'], 'CM-INDESIRABLE': [8000, 'drop', 'drop'] }[c]]).filter(c => c[1].length); const L = mk(NET.cp(cp(cl.concat([['class-default', null, 32000, 'drop']])))), v = { L, cpu: L.c.cp['rt-siege01'].cpu, up: {} }; FAM.forEach(([id, , n]) => { v[id] = E.api.loss(L, 'rt-siege01', n); }); ['ospf', 'eigrp', 'bgp'].forEach(p => { v.up[p] = E.api.nb(L, 'rt-siege01', p) === 1; }); return v; };
  const draw = v => { FAM.forEach(([id]) => { const s = $(el, `[data-f="${id}"] .ect-st`), l = v[id], r = id in v.up; s.className = 'ect-st ' + (l > 0.5 ? 'no' : 'ok'); s.textContent = (r ? (v.up[id] ? 'voisin établi' : 'voisin perdu') : l > 0.5 ? 'ne passe pas' : 'passe') + ` · ${Math.round(l * 100)} % jetés`; }); $(el, '.ect-info').innerHTML = `Attaque en cours, 13 000 paquets par seconde. Processeur : <b>${v.cpu} %</b>. Voisins établis : <b>${Object.values(v.up).filter(Boolean).length} sur 3</b>.`; $(el, '.ect-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Chaque protocole est à sa place.</b>'; };
  el.addEventListener('change', e => { const s = e.target.closest('[data-s]'); if (!s) return; at[s.dataset.s] = s.value; const v = calc(); while (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(v); });
  draw(calc()); okFb(el, true, 'Au départ, rien n\'est classé : tout partage le sort de l\'attaque.');
};

// ================================================================ 7. trouver le bon débit
/* curseur de débit, action d'excédent et charge BGP : la classe du routage tient-elle ? */
const RT = [8000, 16000, 32000, 64000, 128000, 256000, 512000, 1000000, 4000000];
W.ectDebit = (el, o = {}, solve = () => {}) => {
  let k = 0, big = false, ex = 'drop'; const kb = n => n >= 1e6 ? n / 1e6 + ' Mbit/s' : n / 1000 + ' kbit/s';
  el.innerHTML = `<div class="ect-g"><p class="ect-task" aria-live="polite"></p><label class="ect-sl"><span>police de CM-ROUTAGE</span><input type="range" min="0" max="${RT.length - 1}" value="0"><output></output></label><div class="ect-row"><button type="button" class="btn ghost" data-b="big" aria-pressed="false">BGP échange sa table complète</button><button type="button" class="btn ghost" data-b="ex" aria-pressed="false">exceed-action transmit</button></div><div class="ect-br"><span>Débit offert</span><div class="ect-bar"><i></i><span></span></div></div><pre class="ect-cfg"></pre><p class="ect-info" aria-live="polite"></p><div class="gfb"></div></div>`;
  const inp = $(el, 'input');
  const calc = () => { const r = RT[+inp.value], L = mk(NET.cp(cp([['CM-ROUTAGE', ['ospf', 'eigrp', 'bgp'], r, ex], ['class-default', null, 32000, 'drop']]), { bgp: big ? 220 : 20 })), q = L.c.cp['rt-siege01'].K['CM-ROUTAGE']; return { r, L, off: q.bps, loss: q.loss, nb: E.api.nb(L, 'rt-siege01'), big, ex }; };
  const draw = v => { $(el, 'output').textContent = kb(v.r); el.querySelectorAll('[data-b]').forEach(b => { const on = b.dataset.b === 'big' ? big : ex === 'transmit'; b.classList.toggle('ect-on', on); b.setAttribute('aria-pressed', on); }); $(el, '.ect-bar i').style.width = Math.min(100, Math.round(100 * v.r / v.off)) + '%'; $(el, '.ect-bar span').textContent = `${kb(Math.round(v.off / 100) * 100)} offerts · ${v.loss ? Math.round(v.loss * 100) + ' % jetés' : 'rien de jeté'}`; $(el, '.ect-cfg').textContent = ` class CM-ROUTAGE\n  police ${v.r} conform-action transmit exceed-action ${ex}`; $(el, '.ect-info').innerHTML = `Voisins établis (OSPF, EIGRP, BGP) : <b>${v.nb} sur 3</b>.`; $(el, '.ect-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Débit maîtrisé.</b>'; };
  const chk = () => { const v = calc(); if (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(v); };
  inp.addEventListener('input', () => draw(calc())); inp.addEventListener('change', chk); el.addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (!b) return; if (b.dataset.b === 'big') big = !big; else ex = ex === 'drop' ? 'transmit' : 'drop'; chk(); }); draw(calc());
};

// ================================================================ 8. combien de secondes avant l'invite ?
/* trois réglages : délai, nombre d'essais, serveurs muets placés avant le bon ; la durée vient d'une vraie connexion simulée */
W.ectAttente = (el, o = {}, solve = () => {}) => {
  let k = 0; const v = { pr: 'tac', t: 5, n: 1 }; const sl = (c, t, a, b, x) => `<label class="ect-sl"><span>${t}</span><input type="range" class="${c}" min="${a}" max="${b}" value="${x}"><output></output></label>`;
  el.innerHTML = `<div class="ect-g"><p class="ect-task" aria-live="polite"></p><div class="ect-row"><button type="button" class="btn ghost" data-p="tac">TACACS+</button><button type="button" class="btn ghost" data-p="rad">RADIUS, 3 retransmissions</button></div>${sl('s1', 'timeout du serveur (s)', 1, 10, 5)}${sl('s2', 'serveurs muets avant le bon', 0, 2, 1)}<div class="ect-br"><span>Attente avant l'invite</span><div class="ect-bar"><i></i><span></span></div></div><p class="ect-info" aria-live="polite"></p><div class="gfb"></div></div>`;
  const calc = () => {
    const rad = v.pr === 'rad', kw = rad ? 'radius' : 'tacacs', L0 = []; for (let i = 0; i < v.n; i++) L0.push(`${kw} server MORT${i}\n address ipv4 10.10.20.9${i}\n key x\n timeout ${v.t}`); L0.push(`${kw} server BON\n address ipv4 10.10.20.${rad ? 22 : 49}\n key ${rad ? RKEY : KEY}\n timeout ${v.t}`);
    const L = mk(NET.aaa(`aaa new-model\n${L0.join('\n')}\naaa group server ${rad ? 'radius' : 'tacacs+'} G\n${L0.map(x => ' server name ' + x.match(/server (\S+)/)[1]).join('\n')}\nip ${kw} source-interface Loopback0\naaa authentication login default group G local\naaa authorization exec default group G local`, { rad: true })); L.quiet = true;
    const r = X.login(L, { d: 'rt-siege01', kind: 'ssh', v: 0, user: 'quentin', pw: PW.q, from: 'adm-ql01', src: L.D['adm-ql01'].ip }); return { s: r.wait, ok: r.ok };
  };
  const draw = r => { const mu = v.n > 1 ? v.n + ' serveurs muets' : v.n ? '1 serveur muet' : 'aucun serveur muet'; el.querySelectorAll('[data-p]').forEach(b => { const on = b.dataset.p === v.pr; b.classList.toggle('ect-on', on); b.setAttribute('aria-pressed', on); }); const u = el.querySelectorAll('output'); u[0].textContent = v.t + ' s'; u[1].textContent = v.n; $(el, '.ect-bar i').style.width = Math.min(100, r.s * 100 / 80) + '%'; $(el, '.ect-bar span').textContent = r.s ? r.s + ' secondes' : 'immédiat'; $(el, '.ect-info').innerHTML = v.pr === 'tac' ? `TACACS+ : ${mu} × ${v.t} s, <b>deux fois</b> (authentification, puis autorisation du shell).` : `RADIUS : ${mu} × ${v.t} s × <b>4 envois</b> (le premier et 3 retransmissions).`; $(el, '.ect-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tu sais lire une attente.</b>'; };
  const chk = () => { const r = calc(); if (k < o.goals.length && o.goals[k].c(v, r)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(r); };
  el.querySelectorAll('input').forEach(i => { i.addEventListener('input', () => { v.t = +$(el, '.s1').value; v.n = +$(el, '.s2').value; draw(calc()); }); i.addEventListener('change', chk); }); el.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { v.pr = b.dataset.p; chk(); } }); draw(calc());
};
})(typeof window !== 'undefined' ? window : globalThis);

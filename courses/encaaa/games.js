/* Uptime — cours ENCAAA : mini-jeux. Terminal guidé, topologie vivante, lecture de sorties et décisions de filtrage
   utilisent le vrai simulateur du cours (G.AAX) : la ligne d'une liste qui décide, la méthode AAA qui tranche et la part
   de trafic jetée par le CoPP sont calculées, jamais recopiées. */
(function (G) {
'use strict';
const X = G.AAX, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES;
const $ = (r, s) => r.querySelector(s);
const code = s => `<code class="eaa-mono">${esc(s)}</code>`;
function choices(box, opts, onPick) {
  const b = document.createElement('div'); b.className = 'eaa-ch'; b.setAttribute('role', 'group');
  opts.forEach((o, k) => { const t = document.createElement('button'); t.type = 'button'; t.className = 'btn eaa-opt'; t.dataset.k = k; t.innerHTML = o; t.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); t.classList.add('eaa-picked'); onPick(k); }); b.appendChild(t); });
  box.appendChild(b); return { good: k => b.querySelectorAll('button')[k].classList.add('eaa-good') };
}

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {}, PW = X.PW, KEY = X.KEY, M24 = '255.255.255.0';
const TACH = clients => ({ ip: '10.10.20.49/24', gw: '10.10.20.1', svc: ['tcp/49', 'tcp/22'], tac: { clients, users: { quentin: { pw: PW.q, priv: 15 }, hugo: { pw: PW.h, priv: 15, permit: ['show .*', 'ping .*', 'clear counters', 'exit'] } } } });
const BASE = `ip domain name aurora.local\ncrypto key generate rsa modulus 2048\nusername secours privilege 15 algorithm-type scrypt secret ${PW.s}`;
// un routeur, un poste d'administration, un poste inconnu, un serveur TACACS+ (facultatif)
NET.adm = (cfg = '', o = {}) => ({ devs: ['rt-siege01'], hosts: Object.assign({ 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'pc-inconnu': { ip: '10.10.10.66/24', gw: '10.10.10.1' } }, o.tac ? { 'srv-tac01': TACH(o.clients || { '10.10.255.11': KEY }) } : {}),
  segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'rt-siege01:Gi0/0/1'] }, { id: 'V10', kind: 'lan', ends: ['pc-inconnu', 'rt-siege01:Gi0/0/3'] }].concat(o.tac ? [{ id: 'V20', kind: 'lan', ends: ['srv-tac01', 'rt-siege01:Gi0/0/2'] }] : []), busy: o.busy ? { 'rt-siege01': [0, 1, 2, 3, 4].map(v => ({ v, u: 'sauve', from: '10.10.20.31', idle: '00:01:12' })) } : {},
  cfg: { 'rt-siege01': `hostname rt-siege01\n${o.bare ? '' : BASE + '\n'}interface Lo0\n ip address 10.10.255.11 255.255.255.255\ninterface Gi0/0/1\n ip address 10.10.99.1 ${M24}\n no shutdown\ninterface Gi0/0/2\n ip address 10.10.20.1 ${M24}\n no shutdown\ninterface Gi0/0/3\n ip address 10.10.10.1 ${M24}\n no shutdown\n${o.bare || /line vty/.test(cfg) ? '' : 'line vty 0 15\n login local\n transport input ssh\n'}${cfg}` } });
NET.AAA = `aaa new-model\ntacacs server TAC01\n address ipv4 10.10.20.49\n key ${KEY}\naaa group server tacacs+ ADMIN-TAC\n server name TAC01\nip tacacs source-interface Loopback0\naaa authentication login CONSOLE local\nline console 0\n login authentication CONSOLE\nline vty 0 15\n transport input ssh\n`;
// un routeur, un réseau de postes, un réseau de serveurs
NET.acl = (cfg = '') => ({ devs: ['rt-stade01'], hosts: { 'pc-thomas': { ip: '10.40.10.35/24', gw: '10.40.10.1' }, 'pc-ondalis': { ip: '10.40.30.15/24', gw: '10.40.30.1' }, web01: { ip: '10.40.20.80/24', gw: '10.40.20.1', svc: ['tcp/443', 'tcp/80', 'tcp/22'] }, 'srv-fichiers': { ip: '10.40.20.30/24', gw: '10.40.20.1', svc: ['tcp/445'] } },
  segs: [{ id: 'GUI', kind: 'lan', ends: ['pc-thomas', 'rt-stade01:Gi0/0/1'] }, { id: 'PRE', kind: 'lan', ends: ['pc-ondalis', 'rt-stade01:Gi0/0/2'] }, { id: 'SRV', kind: 'lan', ends: ['web01', 'srv-fichiers', 'rt-stade01:Gi0/0/3'] }], cfg: { 'rt-stade01': `hostname rt-stade01\ninterface Gi0/0/1\n ip address 10.40.10.1 ${M24}\n no shutdown\ninterface Gi0/0/2\n ip address 10.40.30.1 ${M24}\n no shutdown\ninterface Gi0/0/3\n ip address 10.40.20.1 ${M24}\n no shutdown\n${cfg}` } });
// deux routeurs voisins OSPF, une source hostile sur Internet
NET.cp = (cfg = '', pps = 14000) => ({ devs: ['rt-siege01', 'sw-coeur01'], hosts: { 'adm-ql01': { ip: '10.10.99.21/24', gw: '10.10.99.1' }, 'pc-inconnu': { ip: '198.51.100.66/24', gw: '198.51.100.1' } }, segs: [{ id: 'V99', kind: 'lan', ends: ['adm-ql01', 'sw-coeur01:Vl99'] }, { id: 'T1', ends: ['sw-coeur01:Te1/1/1', 'rt-siege01:Gi0/0/1'] }, { id: 'INET', kind: 'lan', ends: ['pc-inconnu', 'rt-siege01:Gi0/0/0'] }],
  ospf: [['rt-siege01:Gi0/0/1', 'sw-coeur01:Te1/1/1']], oroutes: { 'rt-siege01': [['10.10.99.0/24', '10.10.254.1', 'Gi0/0/1']], 'sw-coeur01': [['10.10.255.11/32', '10.10.254.2', 'Te1/1/1']] },
  traffic: [{ n: 'icmp', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'icmp', s: '198.51.100.66', dst: '198.51.100.1', pps, sz: 1000 }, { n: 'ssh', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'tcp', s: '10.10.99.21', dst: '10.10.255.11', sp: 51000, dp: 22, pps: 30, sz: 120 }, { n: 'ospf', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'ospf', s: '10.10.254.1', dst: '224.0.0.5', dscp: 48, pps: 2, sz: 120 }],
  cfg: { 'rt-siege01': `hostname rt-siege01\n${BASE}\ninterface Lo0\n ip address 10.10.255.11 255.255.255.255\ninterface Gi0/0/0\n ip address 198.51.100.1 ${M24}\n no shutdown\ninterface Gi0/0/1\n ip address 10.10.254.2 255.255.255.252\n no shutdown\nline vty 0 15\n login local\n transport input ssh\nip access-list extended CP-ICMP\n permit icmp any any\nip access-list extended CP-ROUTAGE\n permit ospf any any\nip access-list extended CP-ADMIN\n permit tcp 10.10.99.0 0.0.0.255 any eq 22\n${cfg}`,
    'sw-coeur01': `hostname sw-coeur01\ninterface Lo0\n ip address 10.10.255.1 255.255.255.255\ninterface Vlan99\n ip address 10.10.99.1 ${M24}\ninterface Te1/1/1\n no switchport\n ip address 10.10.254.1 255.255.255.252` } });
const POS = X.POS = { adm: { 'adm-ql01': [90, 60], V99: [250, 60], 'pc-inconnu': [90, 160], V10: [250, 160], 'srv-tac01': [90, 265], V20: [250, 265], 'rt-siege01': [560, 155] }, acl: { 'pc-thomas': [90, 80], GUI: [230, 80], 'pc-ondalis': [90, 240], PRE: [230, 240], 'rt-stade01': [410, 155], SRV: [550, 155], web01: [680, 80], 'srv-fichiers': [680, 240] }, cp: { 'adm-ql01': [80, 150], V99: [190, 150], 'sw-coeur01': [320, 150], 'rt-siege01': [500, 150], INET: [610, 150], 'pc-inconnu': [690, 230] } };
const mk = (net, view) => E.createLab({ id: 'encaaa-jeu', view: view || '', net });
// sortie réelle de commandes sur un réseau miniature : la dernière est rendue
X.sortie = (net, dev, cmd, before = []) => { const L = mk(net), S = E.session(L, dev); if (X.isDev(L.D[dev])) Object.assign(S, { mode: 'priv', priv: 15 }); before.forEach(c => (typeof c === 'function' ? c(L) : E.exec(S, c))); X.compute(L); return (E.exec(S, cmd).out || '').replace(/^\n+|\n+$/g, ''); };

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.eaaIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false, hk = -1, hn = 0;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (X.isDev(L.D[n])) { if (o.priv !== false) Object.assign(T[n].S, { mode: 'priv', priv: 15 }); } else T[n].buf = `${n}, poste Debian simulé. « help » liste les outils.\n`; });
  el.innerHTML = `<div class="eaa-g"><div class="eaa-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="eaa-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="eaa-term"><pre class="eaa-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="eaa-line"><span class="eaa-pr"></span><input type="text" class="eaa-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="eaa-row"><button type="button" class="btn ghost eaa-hint">Montre-moi la commande</button><span class="eaa-steps"></span></div></div>`;
  const scr = $(el, '.eaa-scr'), inp = $(el, '.eaa-in'), pr = $(el, '.eaa-pr'), task = $(el, '.eaa-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = (t.ask || E.prompt(t.S)).split('\n').pop(); inp.type = t.sec ? 'password' : 'text'; el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.eaa-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.eaa-hint').hidden = done;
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
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.eaa-hint')) { const s = o.steps[k], q = String(s.sol).split('\n'); if (s.dev && devs.includes(s.dev)) cur = s.dev; if (hk !== k) { hk = k; hn = 0; } draw(); inp.value = q[hn++ % q.length]; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.eaa = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.eaaLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="eaa-g"><p>${r.p}</p><div class="eaa-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="eaa-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="eaa-ln" data-i="${i}">${esc(x)}</button>` : '<div class="eaa-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('eaa-good'); }); if (i !== good) t.classList.add('eaa-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. topologie vivante : provoque des pannes, observe
/* opts = { net, view, pos, seg, acts: [{ t, off, on(L), undo(L) }], goals: [{ t, c(L, A) }], info(L, A) } */
W.eaaPanne = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net(), o.view), A = E.api, st = o.acts.map(() => false); let k = 0; const lab = { pos: o.pos, seg: o.seg, view: o.view, routers: {} };
  el.innerHTML = `<div class="eaa-g"><p class="eaa-task" aria-live="polite"></p><div class="eaa-topo"><svg viewBox="0 0 760 340" class="tsvg" role="img" aria-label="Topologie"></svg></div><p class="eaa-info" aria-live="polite"></p><div class="eaa-row eaa-acts">${o.acts.map((a, i) => `<button type="button" class="btn ghost" data-i="${i}" aria-pressed="false">${a.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const draw = () => { E.drawTopo($(el, 'svg'), lab, L, null, G.ROUTER_SVG, esc); $(el, '.eaa-info').innerHTML = o.info(L, A); el.querySelectorAll('[data-i]').forEach((b, i) => { b.setAttribute('aria-pressed', st[i]); b.classList.toggle('eaa-on', st[i]); b.innerHTML = st[i] ? o.acts[i].off : o.acts[i].t; }); $(el, '.eaa-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à jouer avec le réseau, ou passe à la suite.'; };
  const fb = (ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; st[i] = !st[i]; (st[i] ? o.acts[i].on : o.acts[i].undo)(L); L.t += 65; X.compute(L); if (k < o.goals.length && o.goals[k].c(L, A)) { fb(true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(); });
  draw(); fb(true, o.intro || 'Utilise les boutons, observe la topologie.');
};

// ================================================================ 4. la ligne qui décide
/* rounds = [{ p, acl: 'commandes de la liste', std?, pk: { pr, s, d, sp, dp, ty, ack }, w }] : quelle ligne traite le paquet ? */
const pkTxt = k => k.pr === 'icmp' ? `icmp ${k.s} → ${k.d}${k.ty === 0 ? ' (echo-reply)' : ' (echo)'}` : k.pr === 'tcp' || k.pr === 'udp' ? `${k.pr} ${k.s}:${k.sp} → ${k.d}:${k.dp}${k.ack ? ' (ACK)' : k.pr === 'tcp' ? ' (SYN)' : ''}` : `${k.pr} ${k.s} → ${k.d}`;
W.eaaAcl = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const L = mk(NET.acl(`ip access-list ${r.std ? 'standard' : 'extended'} ESSAI\n${r.acl}`)), d = L.D['rt-stade01'], A = d.acl.ESSAI, e = X.aceFor(L, d, 'ESSAI', { pr: r.pk.pr, s: X.ip2n(r.pk.s), d: X.ip2n(r.pk.d || '0.0.0.0'), sp: r.pk.sp || 0, dp: r.pk.dp || 0, ty: r.pk.ty == null ? 8 : r.pk.ty, ack: !!r.pk.ack }), gi = e ? A.ent.indexOf(e) : A.ent.length, act = e ? e.act : 'deny';
  b.innerHTML = `<div class="eaa-g">${r.p ? `<p>${r.p}</p>` : ''}<p class="eaa-pk">Paquet : <code>${esc(r.std ? 'source ' + r.pk.s : pkTxt(r.pk))}</code></p><div class="eaa-out" role="group" aria-label="Liste d'accès"><div class="eaa-cmd">${r.std ? 'Standard' : 'Extended'} IP access list ESSAI</div>${A.ent.map((x, i) => `<button type="button" class="eaa-ln" data-i="${i}">    ${x.seq} ${esc(X.aceTxt(x, A.std, true))}</button>`).join('')}<button type="button" class="eaa-ln eaa-imp" data-i="${A.ent.length}">    (aucune : deny implicite)</button></div></div>`;
  b.addEventListener('click', z => { const t = z.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === gi) x.classList.add('eaa-good'); }); if (i !== gi) t.classList.add('eaa-picked'); done(i === gi, `Le paquet est <b>${act === 'permit' ? 'accepté' : 'refusé'}</b>. ${r.w}`); });
}, solve, o.intro || 'Clique la première ligne qui correspond au paquet. La lecture s\'arrête là.');

// ================================================================ 5. la méthode AAA qui tranche
/* rounds = [{ p, ms: ['group ADMIN-TAC', 'local'], srv: 'ok' | 'mute', u: { tac, loc }, w }] ; u.tac et u.loc : true (bon secret), false (refus) */
function decide(r) { for (let i = 0; i < r.ms.length; i++) { const m = r.ms[i]; if (/^group/.test(m)) { if (r.srv === 'mute') continue; return { i, ok: r.u.tac }; } if (m === 'none') return { i, ok: true }; if (m === 'enable') return { i, ok: !!r.u.en }; return { i, ok: r.u.loc }; } return { i: -1, ok: false }; }
W.eaaMeth = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const g = decide(r), names = r.ms.map(m => m === 'local' ? 'comptes locaux' : m === 'none' ? 'aucun contrôle' : m === 'enable' ? 'enable secret' : 'serveur TACACS+'), o1 = []; r.ms.forEach((m, i) => { if (m !== 'none') o1.push({ i, ok: false, t: `${code(m)} tranche : accès <b>refusé</b>` }); o1.push({ i, ok: true, t: `${code(m)} tranche : accès <b>accordé</b>` }); }); o1.push({ i: -1, ok: false, t: 'Aucune méthode ne répond : accès <b>refusé</b>' });
  b.innerHTML = `<div class="eaa-g"><p>${r.p}</p><div class="eaa-chain">${r.ms.map((m, i) => `<div class="eaa-m ${/^group/.test(m) && r.srv === 'mute' ? 'off' : ''}"><small>${i + 1}</small><b>${esc(m)}</b><span>${esc(names[i])}</span><em>${/^group/.test(m) ? (r.srv === 'mute' ? 'silencieux' : 'en marche') : ''}</em></div>`).join('<i aria-hidden="true">→</i>')}</div></div>`;
  const gi = o1.findIndex(x => x.i === g.i && x.ok === g.ok), ch = choices($(b, '.eaa-g'), o1.map(x => x.t), k => { ch.good(gi); done(k === gi, r.w); });
}, solve, o.intro || 'On passe à la méthode suivante seulement quand la précédente ne répond pas. Un refus est une réponse.');

// ================================================================ 6. masque générique : couvrir exactement une plage
/* goals = [{ t, a, b, w }] : bornes à couvrir, deux derniers octets de 10.10.x.y */
W.eaaWild = (el, o = {}, solve = () => {}) => {
  let k = 0; const V = [0, 1, 3, 7, 15, 31, 63, 127, 255];
  const sl = (c, t, mx, v) => `<label class="eaa-sl"><span>${t}</span><input type="range" class="${c}" min="0" max="${mx}" value="${v}"><output></output></label>`;
  el.innerHTML = `<div class="eaa-g"><p class="eaa-task" aria-live="polite"></p>${sl('n3', 'Adresse, 3e octet', 255, 0)}${sl('w3', 'Masque générique, 3e octet', 8, 0)}${sl('w4', 'Masque générique, 4e octet', 8, 8)}<div class="eaa-out"><div class="eaa-cmd"></div></div><p class="eaa-info" aria-live="polite"></p><div class="gfb"></div></div>`;
  const q = c => $(el, '.' + c), val = () => { const n = +q('n3').value, a = V[+q('w3').value], z = V[+q('w4').value]; return { n, a, z, lo: (n & ~a & 255) * 256, hi: ((n | a) & 255) * 256 + z }; }, ipt = x => `10.10.${x >> 8}.${x & 255}`;
  const draw = () => { const v = val(), out = el.querySelectorAll('output'); out[0].textContent = v.n; out[1].textContent = v.a; out[2].textContent = v.z; q('eaa-cmd').textContent = `permit 10.10.${v.n & ~v.a & 255}.0 0.0.${v.a}.${v.z}`; q('eaa-info').innerHTML = `Adresses reconnues : <b>${ipt(v.lo)}</b> à <b>${ipt(v.hi)}</b>, soit ${((v.a + 1) * (v.z + 1)).toLocaleString('fr-FR')}.`; q('eaa-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Masques maîtrisés.</b>'; };
  const chk = () => { const v = val(), g = o.goals[k]; if (g && v.lo === g.a && v.hi === g.b) { const f = q('gfb'); f.className = 'gfb ok'; f.innerHTML = `<b>Oui.</b> ${g.w}`; k++; if (k === o.goals.length) solve(); } draw(); };
  el.querySelectorAll('input').forEach(i => { i.addEventListener('input', draw); i.addEventListener('change', chk); }); draw();
};

// ================================================================ 7. régler un CoPP
/* deux curseurs (débit ICMP, débit de class-default) et un sélecteur : dans quelle classe tombe OSPF ? */
W.eaaPol = (el, o = {}, solve = () => {}) => {
  let k = 0, own = false; const R = [8000, 16000, 32000, 64000, 128000, 512000, 2000000, 8000000, 32000000, 200000000];
  const L = mk(NET.cp('class-map match-all CM-ICMP\n match access-group name CP-ICMP\nclass-map match-all CM-ROUTAGE\n match access-group name CP-ROUTAGE\nclass-map match-all CM-ADMIN\n match access-group name CP-ADMIN\npolicy-map COPP\n class CM-ADMIN\n  police 512000 conform-action transmit exceed-action drop\n class CM-ICMP\n  police 200000000 conform-action transmit exceed-action drop\n class class-default\n  police 128000 conform-action transmit exceed-action drop\ncontrol-plane\n service-policy input COPP')), d = L.D['rt-siege01'], pm = d.pm.COPP;
  L.traffic.push({ n: 'udp', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'udp', s: '198.51.100.66', dst: '198.51.100.1', sp: 4000, dp: 9999, pps: 400, sz: 500 });
  const bar = (c, t) => `<div class="eaa-br" data-n="${c}"><span>${t}</span><div class="eaa-bar"><i></i><span></span></div></div>`;
  el.innerHTML = `<div class="eaa-g"><p class="eaa-task" aria-live="polite"></p><label class="eaa-sl"><span>police de CM-ICMP</span><input type="range" class="r1" min="0" max="9" value="9"><output></output></label><label class="eaa-sl"><span>police de class-default</span><input type="range" class="r2" min="0" max="9" value="4"><output></output></label><div class="eaa-row"><button type="button" class="btn ghost own" aria-pressed="false">Ajouter class CM-ROUTAGE, sans limite</button></div>${bar('icmp', 'ICMP (inondation)')}${bar('udp', 'UDP inconnu')}${bar('ssh', 'SSH de Quentin')}${bar('ospf', 'OSPF')}<p class="eaa-info" aria-live="polite"></p><div class="gfb"></div></div>`;
  const kb = n => n >= 1e6 ? n / 1e6 + ' Mbit/s' : n / 1000 + ' kbit/s';
  const calc = () => { pm.cl.find(c => c.n === 'CM-ICMP').act.rate = R[+$(el, '.r1').value]; pm.cl.find(c => c.n === 'class-default').act.rate = R[+$(el, '.r2').value]; pm.cl = pm.cl.filter(c => c.n !== 'CM-ROUTAGE'); if (own) pm.cl.unshift({ n: 'CM-ROUTAGE', act: null }); X.compute(L); const f = n => L.c.cp['rt-siege01'].fl.find(x => x.n === n); return { cpu: L.c.cp['rt-siege01'].cpu, icmp: f('icmp').loss, udp: f('udp').loss, ssh: f('ssh').loss, ospf: f('ospf').loss, up: E.api.nb(L, 'rt-siege01') === 1, own, f }; };
  const draw = v => { const o1 = el.querySelectorAll('output'); o1[0].textContent = kb(R[+$(el, '.r1').value]); o1[1].textContent = kb(R[+$(el, '.r2').value]); $(el, '.own').setAttribute('aria-pressed', own); $(el, '.own').classList.toggle('eaa-on', own); $(el, '.own').textContent = own ? 'Retirer class CM-ROUTAGE' : 'Ajouter class CM-ROUTAGE, sans limite'; el.querySelectorAll('.eaa-br').forEach(x => { const l = v[x.dataset.n]; $(x, 'i').style.width = Math.round(100 * (1 - l)) + '%'; $(x, '.eaa-bar span').textContent = `${v.f(x.dataset.n).cls} · ${l ? (100 * l).toFixed(l > 0.99 ? 2 : 0) + ' % jetés' : 'rien de jeté'}`; }); $(el, '.eaa-info').innerHTML = `Processeur : <b>${v.cpu} %</b>. Voisin OSPF : <b>${v.up ? 'FULL' : 'perdu'}</b>.`; $(el, '.eaa-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Le plan de contrôle est protégé.</b> Continue à régler, ou passe à la suite.'; };
  const chk = () => { const v = calc(); if (k < o.goals.length && o.goals[k].c(v)) { const f = $(el, '.gfb'); f.className = 'gfb ok'; f.innerHTML = `<b>Oui.</b> ${o.goals[k].w}`; k++; if (k === o.goals.length) solve(); } draw(v); };
  el.querySelectorAll('input').forEach(i => { i.addEventListener('input', () => draw(calc())); i.addEventListener('change', chk); }); $(el, '.own').addEventListener('click', () => { own = !own; chk(); }); draw(calc());
};

// ================================================================ 8. type 7 : le brouillage qui n'en est pas un
W.eaaType7 = (el, o = {}, solve = () => {}) => {
  let n = 0; el.innerHTML = `<div class="eaa-g"><p class="eaa-task" aria-live="polite"></p><label class="eaa-fld"><span>Mot de passe à protéger</span><input type="text" class="eaa-txt" maxlength="20" value="Match2027" autocomplete="off" spellcheck="false"></label><div class="eaa-row"><button type="button" class="btn go7">Écrire en type 7</button><button type="button" class="btn ghost un7" disabled>Lire la configuration volée</button><button type="button" class="btn ghost go9" disabled>Écrire en type 9</button></div><div class="eaa-out"><div class="eaa-cmd">username hugo password 0 Match2027</div></div><p class="eaa-info" aria-live="polite">Rien n'est encore protégé.</p></div>`;
  const pw = () => $(el, '.eaa-txt').value.replace(/\s/g, '') || 'Match2027', cmd = $(el, '.eaa-cmd'), inf = $(el, '.eaa-info'), T = ['<b>1.</b> Écris le mot de passe en type 7, comme le fait <code>service password-encryption</code>.', '<b>2.</b> Mets-toi à la place de quelqu\'un qui a trouvé cette configuration sur un partage.', '<b>3.</b> Recommence avec le type 9.', '<b>Vu.</b> Le type 7 cache, le type 9 protège.']; let c7 = '';
  const step = k => { n = Math.max(n, k); $(el, '.eaa-task').innerHTML = T[n]; $(el, '.un7').disabled = n < 1; $(el, '.go9').disabled = n < 2; }; step(0);
  $(el, '.go7').addEventListener('click', () => { c7 = X.enc7(pw(), 8); cmd.textContent = 'username hugo password 7 ' + c7; inf.innerHTML = 'Illisible à l\'œil nu. Les deux premiers chiffres indiquent où commencer dans une clé <b>publique, la même pour tous</b> les équipements Cisco.'; step(1); });
  $(el, '.un7').addEventListener('click', () => { cmd.textContent = `username hugo password 7 ${c7}   →   ${X.dec7(c7)}`; inf.innerHTML = 'Retrouvé instantanément, sans rien deviner : un simple calcul inverse. Le type 7 empêche seulement de lire par-dessus l\'épaule.'; step(2); });
  $(el, '.go9').addEventListener('click', () => { cmd.textContent = 'username hugo secret 9 ' + X.hashPw(9, pw()); inf.innerHTML = 'Ici, aucun calcul inverse. Il faut essayer les mots de passe un par un, et <b>scrypt</b> rend chaque essai lent et gourmand en mémoire.'; step(3); solve(); });
};
X.decide = decide;
})(typeof window !== 'undefined' ? window : globalThis);

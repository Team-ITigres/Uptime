/* Uptime — cours ENAFILTRE : mini-jeux. Terminal guidé, lecture de sorties, ligne qui décide, enquête, banc d'essai uRPF, horloge et
   plage horaire, chantier d'une liste IPv6, ports du commutateur : tous utilisent le vrai simulateur du cours (G.EFL). Les verdicts
   sont calculés, jamais recopiés. */
(function (G) {
'use strict';
const X = G.EFL, E = X.E, K = G.GAMEKIT, esc = K.esc, W = G.GAMES, LB = X.LAB;
const $ = (r, s) => r.querySelector(s);
const okFb = (el, ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };

// ================================================================ réseaux miniatures partagés par les leçons
const NET = X.NET = {}, { M24, M28, M30, P, itf, head, TZ, swp } = LB, C4 = { names: { 'caisse.aurora.local': ['10.10.20.90', null] } };
/* IPv4 : guichets (VLAN 30) et serveurs (VLAN 20) autour de rt-siege01. o = { in3, in2, out2 : listes posées, at, day, clock, bg } */
NET.v4 = (cfg = '', o = {}) => Object.assign({}, C4, { at: o.at || '09:00', day: o.day || 0, clock: o.clock ? { 'rt-siege01': o.clock } : {}, devs: ['rt-siege01'], bg: o.bg || [],
  hosts: { 'pc-guichet1': { ip: '10.10.30.21/24', gw: '10.10.30.1', dns: '10.10.20.53', svc: ['tcp/22'] }, 'pc-guichet2': { ip: '10.10.30.35/24', gw: '10.10.30.1', dns: '10.10.20.53' }, 'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', svc: ['tcp/8443', 'tcp/22'] }, 'srv-dns01': { ip: '10.10.20.53/24', gw: '10.10.20.1', svc: ['udp/53', 'udp/123', 'tcp/22'] } },
  segs: [{ id: 'V30', kind: 'lan', ends: ['pc-guichet1', 'pc-guichet2', 'rt-siege01:Gi0/0/3'] }, { id: 'V20', kind: 'lan', ends: ['srv-caisse', 'srv-dns01', 'rt-siege01:Gi0/0/2'] }],
  cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${o.tz === false ? '' : TZ}${cfg}\n${itf('GigabitEthernet0/0/2', 'Serveurs', '10.10.20.1 ' + M24, null, (o.in2 ? ` ip access-group ${o.in2} in\n` : '') + (o.out2 ? ` ip access-group ${o.out2} out\n` : ''))}${itf('GigabitEthernet0/0/3', 'Guichets', '10.10.30.1 ' + M24, null, o.in3 ? ` ip access-group ${o.in3} in\n` : '')}` } });
/* IPv6 : bureaux (VLAN 10) et serveurs autour de rt-siege01 ; la liste BUREAUX6-IN, si elle est donnée, est posée en entrée */
NET.v6 = (l, o = {}) => ({ at: '09:40', devs: ['rt-siege01'], bg: o.bg || [], names: { 'intranet.aurora.local': [null, P + '20::90'] },
  hosts: { 'pc-lea': { v6: 'slaac', dns: P + '20::53' }, 'pc-hugo': { v6: 'dhcp' }, 'srv-caisse': { v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/443', 'tcp/22'] }, 'srv-dns01': { v6: P + '20::53/64', gw6: 'fe80::1', svc: ['udp/53'] }, 'srv-dhcp01': { v6: P + '20::547/64', gw6: 'fe80::1', svc: ['udp/547'], pool: { 'pc-hugo': P + '10::d042', dns: P + '20::53' } } },
  segs: [{ id: 'V10', kind: 'lan', ends: ['pc-lea', 'pc-hugo', 'rt-siege01:Gi0/0/1'] }, { id: 'V20', kind: 'lan', ends: ['srv-caisse', 'srv-dns01', 'srv-dhcp01', 'rt-siege01:Gi0/0/2'] }],
  cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${l ? `ipv6 access-list BUREAUX6-IN\n${l}\n` : ''}${itf('GigabitEthernet0/0/1', 'Bureaux', null, [P + '10::1/64'], ` ipv6 dhcp relay destination ${P}20::547\n` + (l ? ' ipv6 traffic-filter BUREAUX6-IN in\n' : ''))}${itf('GigabitEthernet0/0/2', 'Serveurs', null, [P + '20::1/64'])}` } });
/* web01 derrière rt-siege01, un guichet derrière rt-stade01 dont le dernier lien n'accepte que 1 400 octets ; STADE6-IN filtre ce qui
   vient du stade */
NET.inter = l => ({ at: '10:15', devs: ['rt-siege01', 'rt-stade01'], names: { 'billetterie.aurora-sport.fr': [null, P + '80::34'] }, hosts: { web01: LB.WEB({ ip: null, gw: null }), 'pc-guichet1': { v6: P + '40::21/64', gw6: 'fe80::1' } },
  segs: [{ id: 'DMZ', ends: ['web01', 'rt-siege01:Gi0/0/1'] }, { id: 'W', ends: ['rt-siege01:Gi0/0/0', 'rt-stade01:Gi0/0/0'] }, { id: 'V40', ends: ['pc-guichet1', 'rt-stade01:Gi0/0/1'] }], adj: [{ pr: 'ospfv3', a: 'rt-siege01:Gi0/0/0', b: 'rt-stade01:Gi0/0/0' }],
  routes: { 'rt-siege01': [[P + '40::/64', 'fe80::21', 'Gi0/0/0', 'O', 2]], 'rt-stade01': [[P + '80::/64', 'fe80::11', 'Gi0/0/0', 'O', 2]] },
  cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${l ? `ipv6 access-list STADE6-IN\n${l}\n` : ''}${itf('GigabitEthernet0/0/1', 'DMZ', null, [P + '80::1/64'])}${itf('GigabitEthernet0/0/0', 'Vers le stade', null, [P + 'f1::1/64', 11], l ? ' ipv6 traffic-filter STADE6-IN in\n' : '')}`, 'rt-stade01': `${head('rt-stade01', '10.10.255.21')}${TZ}${itf('GigabitEthernet0/0/0', 'Vers le siege', null, [P + 'f1::2/64', 21])}${itf('GigabitEthernet0/0/1', 'Guichets', null, [P + '40::1/64'], ' ipv6 mtu 1400\n')}` } });
/* uRPF : bureaux sur Gi0/0/3, opérateur 1 sur Gi0/0/0 (route par défaut), opérateur 2 sur Gi0/0/1 ; g0, g1, g3 = arguments de « reachable-via » */
NET.rpf = (o = {}) => ({ at: '11:00', devs: ['rt-siege01', 'rt-oper01', 'rt-oper02'], bg: o.bg || [], hosts: { 'client-ext': { ip: '198.51.100.77/24', gw: '198.51.100.1' }, 'client-ext2': { ip: '192.0.2.66/24', gw: '192.0.2.1' }, web01: LB.WEB({ v6: null }), 'pc-lea': { ip: '10.10.10.35/24', gw: '10.10.10.1' } },
  segs: [{ id: 'CL', ends: ['client-ext', 'rt-oper02:Gi0/0/1'] }, { id: 'IN', ends: ['client-ext2', 'rt-oper01:Gi0/0/1'] }, { id: 'O12', ends: ['rt-oper01:Gi0/0/2', 'rt-oper02:Gi0/0/2'] }, { id: 'W1', ends: ['rt-oper01:Gi0/0/0', 'rt-siege01:Gi0/0/0'] }, { id: 'W2', ends: ['rt-oper02:Gi0/0/0', 'rt-siege01:Gi0/0/1'] }, { id: 'DMZ', kind: 'lan', ends: ['web01', 'rt-siege01:Te0/0/4'] }, { id: 'V10', kind: 'lan', ends: ['pc-lea', 'rt-siege01:Gi0/0/3'] }],
  cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${o.cfg || ''}\n${[['GigabitEthernet0/0/0', 'Operateur 1', '203.0.113.2 ' + M28, o.g0], ['GigabitEthernet0/0/1', 'Operateur 2', '203.0.113.18 ' + M28, o.g1], ['GigabitEthernet0/0/3', 'Bureaux', '10.10.10.1 ' + M24, o.g3], ['TenGigabitEthernet0/0/4', 'DMZ', '203.0.113.33 ' + M28]].map(([n, d, a, r]) => itf(n, d, a, null, r ? ` ip verify unicast source reachable-via ${r}\n` : '')).join('')}ip route 0.0.0.0 0.0.0.0 203.0.113.1\nip route 198.51.100.0 ${M24} 203.0.113.1`,
    'rt-oper01': `hostname rt-oper01\n${itf('Gi0/0/0', 'Aurora', '203.0.113.1 ' + M28)}${itf('Gi0/0/1', 'Clients', '192.0.2.1 ' + M24)}${itf('Gi0/0/2', 'rt-oper02', '192.168.12.1 ' + M30)}ip route 198.51.100.0 ${M24} 192.168.12.2\nip route 203.0.113.32 ${M28} 203.0.113.2`, 'rt-oper02': `hostname rt-oper02\n${itf('Gi0/0/0', 'Aurora', '203.0.113.17 ' + M28)}${itf('Gi0/0/1', 'Clients', '198.51.100.1 ' + M24)}${itf('Gi0/0/2', 'rt-oper01', '192.168.12.2 ' + M30)}ip route 192.0.2.0 ${M24} 192.168.12.1\nip route 203.0.113.32 ${M28} 203.0.113.18` } });
/* commutateur d'accès : routeur au port 1, Léa au port 5, un partage de connexion au port 14, un usurpateur au port 17.
   p = { 1: ' commandes', 5: …, 14: …, 17: … } ; o = { cfg, ra, steal } */
NET.sw = (p = {}, o = {}) => ({ at: '15:00', devs: ['sw-acces01', 'rt-siege01'], names: { 'billetterie.aurora-sport.fr': [null, P + '80::34'] },
  hosts: Object.assign({ 'pc-lea': { v6: 'slaac', svc: ['tcp/22'] }, 'pc-hugo': { v6: P + '10::42/64', gw6: 'fe80::1', svc: ['tcp/22'] }, 'pc-stage': Object.assign({ v6: 'slaac' }, o.ra === false ? {} : { ra: { pfx: 'fd42:bad:cafe:1::', pref: 'high' } }), 'pc-inconnu': Object.assign({ v6: 'slaac' }, o.steal ? { steal: P + '10::42' } : {}), web01: LB.WEB({ ip: null, gw: null }) }),
  segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'rt-siege01': 'Gi1/0/1', 'pc-lea': 'Gi1/0/5', 'pc-hugo': 'Gi1/0/6', 'pc-stage': 'Gi1/0/14', 'pc-inconnu': 'Gi1/0/17' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'pc-hugo', 'pc-stage', 'pc-inconnu'] }, { id: 'DMZ', ends: ['web01', 'rt-siege01:Te0/0/4'] }],
  cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${TZ}${itf('GigabitEthernet0/0/1', 'Bureaux', null, [P + '10::1/64'])}${itf('TenGigabitEthernet0/0/4', 'DMZ', null, [P + '80::1/64'])}`,
    'sw-acces01': `hostname sw-acces01\n${TZ}device-tracking logging packet drop\ndevice-tracking logging theft\nipv6 nd raguard policy HOTES\n device-role host\nipv6 nd raguard policy ROUTEUR\n device-role router\ndevice-tracking policy SUIVI\ndevice-tracking policy MONTANT\n trusted-port\nipv6 source-guard policy SOURCES\n permit link-local\n${o.cfg || ''}\n${[[1, 'Vers rt-siege01'], [5, 'Lea'], [6, 'Hugo'], [14, 'Salle de reunion'], [17, 'Couloir']].map(([n, d]) => swp(n, d, 10, p[n] ? p[n] + '\n' : '')).join('')}` } });
const mk = (net, view) => E.createLab({ id: 'enafiltre-jeu', view: view || '', net });
// sortie réelle de commandes sur un réseau miniature : la dernière est rendue, messages du journal compris si log
X.sortie = (net, dev, cmd, before = [], log) => { const L = mk(net), S = E.session(L, dev); if (X.isDev(L.D[dev])) S.mode = 'priv'; before.forEach(c => (typeof c === 'function' ? c(L) : E.exec(S, c))); X.compute(L); L.R[dev].out.length = 0; const o = E.exec(S, cmd).out || ''; return [log ? '' : o, ...(log ? L.R[dev].out : [])].join('\n').replace(/^\n+|\n+$/g, ''); };

// ================================================================ 1. terminal guidé
/* opts = { net: () => réseau, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }] } ; last = { dev, cmd, out } */
W.eflIos = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs || Object.keys(L.D).filter(n => X.isDev(L.D[n])), T = {}; let cur = devs[0], k = 0, done = false, hk = -1, hn = 0;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: `${n}, console simulée. Le réseau répond pour de vrai.\n`, h: [], p: -1 }; if (X.isDev(L.D[n])) { if (o.priv !== false) Object.assign(T[n].S, { mode: 'priv', priv: 15 }); } else T[n].buf = `${n}, poste Debian simulé. « help » liste les outils.\n`; });
  el.innerHTML = `<div class="efl-g"><div class="efl-task" aria-live="polite"></div>${devs.length > 1 ? `<div class="efl-tabs" role="tablist">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="efl-term"><pre class="efl-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="efl-line"><span class="efl-pr"></span><input type="text" class="efl-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="efl-row"><button type="button" class="btn ghost efl-hint">Montre-moi la commande</button><span class="efl-steps"></span></div></div>`;
  const scr = $(el, '.efl-scr'), inp = $(el, '.efl-in'), pr = $(el, '.efl-pr'), task = $(el, '.efl-task');
  const draw = () => {
    const t = T[cur]; scr.textContent = t.buf; scr.scrollTop = scr.scrollHeight; pr.textContent = (t.ask || E.prompt(t.S)).split('\n').pop(); inp.type = t.sec ? 'password' : 'text'; el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.efl-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.efl-hint').hidden = done;
    task.innerHTML = done ? `<b>Bravo.</b> ${o.end || 'Tu peux continuer à explorer ce terminal, ou passer à la suite.'}` : `${o.steps[k].dev && devs.length > 1 ? `<b>${o.steps[k].dev}</b> · ` : ''}${o.steps[k].t}`;
  };
  const run = cmd => {
    const t = T[cur], p = t.ask || E.prompt(t.S); t.buf += p + (t.sec ? '' : cmd) + '\n'; if (cmd.trim() && !t.sec) t.h.push(cmd); t.p = -1; const r = E.exec(t.S, cmd) || {}; t.ask = r.ask || null; t.sec = !!r.secret; if (r.clear) t.buf = ''; if (r.out) t.buf += r.out.replace(/\n+$/, '') + '\n';
    const a = (L.R[cur] && L.R[cur].out.splice(0)) || []; if (a.length) t.buf += a.join('\n') + '\n'; for (const n of devs) if (n !== cur && L.R[n]) L.R[n].out.length = 0;
    const last = { dev: cur, cmd: cmd.trim(), out: r.out || '', ok: !/^% |^%[A-Z][a-z]|\^\n/m.test(r.out || '') };
    while (!done && k < o.steps.length) { const s = o.steps[k]; let y = false; try { y = !!s.c(L, E.api, last); } catch (e) { y = false; } if (!y) break; k++; if (k < o.steps.length && o.steps[k].dev && o.steps[k].dev !== cur && devs.includes(o.steps[k].dev)) { cur = o.steps[k].dev; break; } if (o.steps[k] && !o.steps[k].state) break; }
    if (k >= o.steps.length && !done) { done = true; solve(); } draw();
  };
  inp.addEventListener('keydown', e => {
    const t = T[cur]; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; run(v); } else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); const c = E.complete(t.S, inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && !t.S.noHelpKey && !t.sec) { e.preventDefault(); t.buf += (t.ask || E.prompt(t.S)) + inp.value + '?\n' + E.help(t.S, inp.value) + '\n'; draw(); } else if (e.key === 'ArrowUp' && t.h.length) { e.preventDefault(); t.p = t.p < 0 ? t.h.length - 1 : Math.max(0, t.p - 1); inp.value = t.h[t.p]; }
  });
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } if (e.target.closest('.efl-hint')) { const s = o.steps[k], q = String(s.sol).split('\n'); if (s.dev && devs.includes(s.dev)) cur = s.dev; if (hk !== k) { hk = k; hn = 0; } draw(); inp.value = q[hn++ % q.length]; inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el.efl = { run, get k() { return k; }, sol: () => o.steps[k] && o.steps[k].sol, dev: () => cur, set: d => { cur = d; } };
};
// étape validée par la commande tapée (abréviations comprises), sans erreur
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/, ''));

// ================================================================ 2. lire une vraie sortie
/* rounds = [{ p, out: texte | () => texte, a: /ligne attendue/, w }] : cliquer la ligne qui porte la réponse */
W.eflLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const txt = typeof r.out === 'function' ? r.out() : r.out, ls = txt.split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="efl-g"><p>${r.p}</p><div class="efl-out" role="group" aria-label="Sortie de la commande">${r.cmd ? `<div class="efl-cmd">${esc(r.cmd)}</div>` : ''}${ls.map((x, i) => x.trim() ? `<button type="button" class="efl-ln" data-i="${i}">${esc(x)}</button>` : '<div class="efl-ln">&nbsp;</div>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === good) x.classList.add('efl-good'); }); if (i !== good) t.classList.add('efl-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. la ligne qui décide
/* rounds = [{ p, acl, six, at, day, pk: { pr, s, d, sp, dp, ack, ty }, w }] : quelle ligne décide du sort de ce paquet ? */
const T4 = { 8: ' (echo)', 0: ' (echo-reply)' }, T6 = { 128: ' (echo-request)', 129: ' (echo-reply)', 133: ' (router-solicitation)', 134: ' (router-advertisement)', 135: ' (nd-ns)', 136: ' (nd-na)', 2: ' (packet-too-big)' };
const pkTxt = (k, six) => k.pr === 'icmp' ? `icmp ${k.s} → ${k.d}${(six ? T6 : T4)[k.ty] || ''}` : k.pr === 'tcp' || k.pr === 'udp' ? `${k.pr} ${k.s}, port ${k.sp} → ${k.d}, port ${k.dp}${k.ack ? ' (ACK)' : k.pr === 'tcp' ? ' (SYN)' : ''}` : `${k.pr}${k.pr === 'ospf' ? ' (89)' : ''} ${k.s} → ${k.d}`;
W.eflAcl = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const L = mk(NET.v4(`${r.pre || ''}\n${r.six ? 'ipv6 access-list' : 'ip access-list extended'} ESSAI\n${r.acl}`, { at: r.at, day: r.day })), d = L.D['rt-siege01'], A = (r.six ? d.acl6 : d.acl).ESSAI, ent = A.ent.filter(e => e.rem == null), p = { pr: r.pk.pr, s: X.addr(r.pk.s), d: X.addr(r.pk.d), sp: r.pk.sp || 0, dp: r.pk.dp || 0, ty: r.pk.ty != null ? r.pk.ty : 8, ack: !!r.pk.ack }, e = X.aceFor(L, d, 'ESSAI', p), nd = r.six && p.pr === 'icmp' && (p.ty === 135 || p.ty === 136);
  const rows = ent.map(x => `    ${r.six ? X.aceTxt(x) + (x.tr ? ` (${X.trActive(L, d, x.tr) ? '' : 'in'}active)` : '') + ' sequence ' + x.seq : x.seq + ' ' + X.aceTxt(x, false, true) + (x.tr ? ` (${X.trActive(L, d, x.tr) ? '' : 'in'}active)` : '')}`).concat(r.six ? ['    (implicite) permit icmp any any nd-na, puis nd-ns', '    (implicite) deny ipv6 any any'] : ['    (implicite) deny ip any any']), gi = e ? ent.indexOf(e) : r.six ? ent.length + (nd ? 0 : 1) : ent.length, ok = X.aclEval(L, d, 'ESSAI', p) === true;
  b.innerHTML = `<div class="efl-g">${r.p ? `<p>${r.p}</p>` : ''}<p class="efl-pk">Paquet reçu : <code>${esc(pkTxt(r.pk, r.six))}</code></p><div class="efl-out" role="group" aria-label="Liste d'accès"><div class="efl-cmd">${r.six ? 'IPv6 access list' : 'Extended IP access list'} ESSAI</div>${rows.map((x, i) => `<button type="button" class="efl-ln ${i >= ent.length ? 'efl-imp' : ''}" data-i="${i}">${esc(x)}</button>`).join('')}</div></div>`;
  b.addEventListener('click', z => { const t = z.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const i = +t.dataset.i; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === gi) x.classList.add('efl-good'); }); if (i !== gi) t.classList.add('efl-picked'); done(i === gi, `${ok ? 'Le paquet <b>passe</b>.' : 'Le paquet est <b>jeté</b>.'} ${r.w}`); });
}, solve, o.intro || 'Clique la ligne qui décide du sort du paquet. La première qui correspond gagne.');

// ================================================================ 4. enquête : choisir ses preuves, puis accuser
/* opts = { plainte, net, tests: [{ t, dev, cmd, before, log }], need, causes: [{ t, ok, w }] } */
W.eflEnquete = (el, o = {}, solve = () => {}) => {
  const seen = new Set(); let done = false; const need = o.need || 2;
  el.innerHTML = `<div class="efl-g"><p class="efl-pk">${o.plainte}</p><p class="efl-task" aria-live="polite"></p><div class="efl-row efl-tests">${o.tests.map((t, i) => `<button type="button" class="btn ghost" data-t="${i}">${t.t}</button>`).join('')}</div><div class="efl-out" tabindex="0" role="region" aria-label="Sortie de la commande" aria-live="polite"><div class="efl-cmd">Choisis une vérification.</div></div><div class="efl-ch" role="group" aria-label="Causes possibles">${o.causes.map((c, i) => `<button type="button" class="btn efl-opt" data-c="${i}" disabled>${c.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const task = () => { $(el, '.efl-task').innerHTML = done ? '<b>Affaire classée.</b>' : seen.size < need ? `Relève au moins <b>${need} preuves</b> avant d'accuser. Encore ${need - seen.size}.` : '<b>À toi de conclure</b>, ou demande une preuve de plus.'; };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]');
    if (t) { const x = o.tests[+t.dataset.t]; seen.add(x); t.classList.add('efl-on'); const out = X.sortie(o.net(), x.dev, x.cmd, x.before, x.log); $(el, '.efl-out').innerHTML = `<div class="efl-cmd">${esc(x.dev)}${X.HW[x.dev] ? '#' : ':~$ '}${esc(x.cmd)}</div><pre class="efl-pre">${esc(out)}</pre>`; if (seen.size >= need && !done) el.querySelectorAll('[data-c]').forEach(b => { if (!b.classList.contains('efl-picked')) b.disabled = false; }); task(); }
    if (c && !done) { const x = o.causes[+c.dataset.c]; if (x.ok) { done = true; c.classList.add('efl-good'); el.querySelectorAll('[data-c]').forEach(b => { b.disabled = true; }); okFb(el, true, `<b>C'est elle.</b> ${x.w}`); task(); solve(); } else { c.classList.add('efl-picked'); c.disabled = true; okFb(el, false, `<b>Non.</b> ${x.w} Cherche la sortie qui la contredit, puis accuse à nouveau.`); } }
  });
  task();
};

// ================================================================ 5. banc d'essai uRPF
/* source, interface d'arrivée et réglage : le verdict vient de rpfCheck, sur la vraie table de routage. goals = [{ t, c(v), w }] */
const btns = (n, t, m) => `<fieldset class="efl-fs" data-g="${n}"><legend>${t}</legend>${Object.entries(m).map(([a, x]) => `<button type="button" class="btn ghost" data-v="${a}">${x}</button>`).join('')}</fieldset>`;
const press = (el, v) => el.querySelectorAll('[data-g]').forEach(f => f.querySelectorAll('button').forEach(b => { const on = v[f.dataset.g] === b.dataset.v; b.classList.toggle('efl-on', on); b.setAttribute('aria-pressed', on); }));
const box = (t, s, c, e) => `<div class="efl-m ${c || ''}"><small>${t}</small><b>${esc(s)}</b><em>${e || ''}</em></div>`, ARR = '<i aria-hidden="true">→</i>';
const taskOf = (el, o, k, end) => { $(el, '.efl-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : `<b>${end}</b>`; };
const RSRC = { lea: ['10.10.10.35', 'Léa, 10.10.10.35'], vole: ['10.10.10.99', 'une adresse du VLAN 10'], c2: ['198.51.100.77', 'client-ext, 198.51.100.77'], c1: ['192.0.2.66', 'client-ext2, 192.0.2.66'] }, RIF = { 'Gi0/0/3': 'Gi0/0/3, bureaux', 'Gi0/0/0': 'Gi0/0/0, opérateur 1', 'Gi0/0/1': 'Gi0/0/1, opérateur 2' }, RM = { rx: 'rx (strict)', 'rx allow-default': 'rx allow-default', any: 'any (loose)', 'any allow-default': 'any allow-default' };
const WHY = { noroute: 'aucune route vers la source', default: 'seule la route par défaut convient', iface: 'la route repart par une autre interface', null0: 'la route mène à Null0' };
W.eflRpf = (el, o = {}, solve = () => {}) => {
  let k = 0; const v = { src: 'lea', ifn: 'Gi0/0/3', mode: 'rx' };
  el.innerHTML = `<div class="efl-g"><p class="efl-task" aria-live="polite"></p><pre class="efl-cfg">ip route 0.0.0.0 0.0.0.0        → Gi0/0/0
ip route 198.51.100.0 /24       → Gi0/0/0
10.10.10.0/24 connecté          → Gi0/0/3</pre>${btns('src', 'Adresse source du paquet', Object.fromEntries(Object.entries(RSRC).map(([a, x]) => [a, x[1]])))}${btns('ifn', 'Il arrive par', RIF)}${btns('mode', 'ip verify unicast source reachable-via …', RM)}<div class="efl-chain" aria-live="polite"></div><div class="gfb"></div></div>`;
  const calc = () => { const L = mk(NET.rpf({ [{ 'Gi0/0/3': 'g3', 'Gi0/0/0': 'g0', 'Gi0/0/1': 'g1' }[v.ifn]]: v.mode })), d = L.D['rt-siege01'], s = X.addr(RSRC[v.src][0]); v.r = X.rpfCheck(L, d, v.ifn, { pr: 'tcp', s, d: X.addr('203.0.113.34'), sp: 50000, dp: 443 }); v.rt = X.lookup(L, d, s); };
  const draw = () => { calc(); press(el, v); const r = v.r; $(el, '.efl-chain').innerHTML = box('source', RSRC[v.src][0], '', 'arrive par ' + v.ifn) + ARR + box('route de retour', v.rt ? `${X.txt(v.rt.p)}/${v.rt.l}` : 'aucune', '', v.rt ? 'repart par ' + v.rt.ifn : '') + ARR + box('uRPF', r.ok ? 'accepté' : 'jeté', r.ok ? 'efl-pass' : 'efl-fail', r.ok ? 'route valable' : WHY[r.why]); taskOf(el, o, k, 'Tu sais prévoir un verdict uRPF.'); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; v[b.closest('[data-g]').dataset.g] = b.dataset.v; draw(); if (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } });
  draw(); okFb(el, true, 'Change un réglage à la fois. La question d\'uRPF est toujours : « si je répondais à cette source, par où repartirais-je ? »');
};

// ================================================================ 6. l'heure du routeur et la plage horaire
/* trois curseurs : heure vraie de Paris, erreur de l'horloge, heure d'été connue ou non */
W.eflHeure = (el, o = {}, solve = () => {}) => {
  let k = 0; const v = { h: 600, e: 0, dst: '1', day: '0' }, fm = m => `${X.two(Math.floor(m / 60))}:${X.two(m % 60)}`, sl = (c, t, a, b, s, x) => `<label class="efl-sl"><span>${t}</span><input type="range" class="${c}" min="${a}" max="${b}" step="${s}" value="${x}"><output></output></label>`;
  el.innerHTML = `<div class="efl-g"><p class="efl-task" aria-live="polite"></p>${sl('s1', 'Heure vraie à Paris', 360, 1200, 15, 600)}${sl('s2', 'Erreur de l\'horloge (min)', -180, 180, 30, 0)}${btns('dst', 'clock summer-time configuré ?', { 1: 'oui', 0: 'non' })}${btns('day', 'Jour', { 0: 'mardi 30 mars', 4: 'samedi 3 avril', '-4': 'vendredi 26 mars' })}<pre class="efl-cfg"></pre><div class="gfb"></div></div>`;
  const calc = () => { const L = mk(NET.v4(`clock timezone CET 1 0\n${v.dst === '1' ? 'clock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00\n' : ''}time-range HEURES-OUVREES\n periodic weekdays 8:00 to 18:00\nip access-list extended PRESTA-IN\n permit tcp host 198.51.100.77 any eq 22 time-range HEURES-OUVREES\n deny ip any any`, { tz: false })), d = L.D['rt-siege01']; L.off = (v.h - 480) * 60000 + v.day * 86400000 + (v.day === '-4' ? 3600000 : 0); L.t = 600; d.skew = v.e * 60000; v.on = X.trActive(L, d, 'HEURES-OUVREES'); v.clk = X.fmtClock(L, d).replace(/\.\d+/, ''); v.out = `rt-siege01#show clock\n${v.clk}\nrt-siege01#show time-range\n${X.show.tr(L, d)}`; };
  const draw = () => { calc(); press(el, v); const u = el.querySelectorAll('output'); u[0].textContent = fm(v.h); u[1].textContent = (v.e > 0 ? '+' : '') + v.e; $(el, '.efl-cfg').textContent = v.out; taskOf(el, o, k, 'L\'heure n\'a plus de secret.'); };
  const chk = () => { draw(); if (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } };
  el.querySelectorAll('input').forEach(i => { i.addEventListener('input', () => { v.h = +$(el, '.s1').value; v.e = +$(el, '.s2').value; draw(); }); i.addEventListener('change', chk); }); el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { v[b.closest('[data-g]').dataset.g] = b.dataset.v; chk(); } });
  draw(); okFb(el, true, 'La plage est de 8 h à 18 h, en semaine. Le routeur ne connaît que SA propre horloge.');
};

// ================================================================ 7. chantier d'une liste IPv6
/* lignes à cocher, dans l'ordre ; les services sont essayés sur le vrai réseau miniature NET.inter */
const L6 = [['permit 89 any any', 'OSPFv3'], ['permit icmp any any nd-ns', 'NS explicite'], ['permit icmp any any nd-na', 'NA explicite'], ['permit icmp any any packet-too-big', 'Packet Too Big'], [`permit tcp ${P}40::/64 host ${P}80::34 eq 443`, 'HTTPS'], ['deny ipv6 any any log', 'refus explicite']];
W.eflListe6 = (el, o = {}, solve = () => {}) => {
  let k = 0; const on = L6.map((_, i) => (o.start || [4, 5]).includes(i)), v = {};
  el.innerHTML = `<div class="efl-g"><p class="efl-task" aria-live="polite"></p><p class="efl-pk">rt-siege01, <code>Gi0/0/0</code>, face au stade : <code>ipv6 traffic-filter STADE6-IN in</code></p><div class="efl-ch" role="group" aria-label="Lignes de la liste">${L6.map(([a, t], i) => `<label class="efl-tog"><input type="checkbox" data-l="${i}" ${on[i] ? 'checked' : ''}><code>${esc(a)}</code><span>${t}</span></label>`).join('')}</div><div class="efl-svc" aria-live="polite"></div><div class="gfb"></div></div>`;
  const calc = () => { const l = L6.filter((_, i) => on[i]).map(x => x[0]).join('\n'), L = mk(NET.inter(l)), A = E.api; v.on = on; v.n = on.filter(Boolean).length; v.nd = !!X.hop(L, X.segOf(L, 'rt-siege01', 'Gi0/0/0'), 'rt-siege01', 'Gi0/0/0', X.addr('fe80::21'), { s: X.addr('fe80::11'), d: X.addr('fe80::21') }, 0).o; v.ospf = A.nb(L, 'rt-siege01', 'ospfv3') === 1; const r = A.flow(L, 'pc-guichet1', P + '80::34', 'tcp', 443, { big: true }); v.https = r.ok; v.page = r.ok && r.data; v.ssh = A.flow(L, 'pc-guichet1', P + '80::34', 'tcp', 22).ok; };
  const draw = () => { calc(); $(el, '.efl-svc').innerHTML = [['Voisin IPv6 résolu (ND)', v.nd], ['Voisin OSPFv3 établi', v.ospf], ['Connexion HTTPS ouverte', v.https], ['Page reçue en entier', v.page], ['SSH vers web01 refusé', !v.ssh]].map(([t, y]) => `<span class="efl-st ${y ? 'ok' : 'no'}">${y ? '✓' : '✗'} ${t}</span>`).join(''); taskOf(el, o, k, 'La liste est juste.'); };
  el.addEventListener('change', e => { const c = e.target.closest('[data-l]'); if (!c) return; on[+c.dataset.l] = c.checked; draw(); if (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } }); draw(); okFb(el, true, 'Coche et décoche : chaque voyant est un vrai essai.');
};

// ================================================================ 8. les ports du commutateur d'accès
/* une politique par port, au choix ; l'état des machines et la table de liaisons viennent du simulateur */
const PT = [['1', 'Gi1/0/1', 'rt-siege01'], ['5', 'Gi1/0/5', 'pc-lea'], ['14', 'Gi1/0/14', 'pc-stage (partage de connexion)'], ['17', 'Gi1/0/17', 'pc-inconnu (vise l\'adresse de Hugo)']], PO = { '': 'rien', H: 'RA guard, rôle host', R: 'RA guard, rôle router', HT: 'RA guard host + device-tracking', HTS: 'host + tracking + source guard', RM: 'RA guard router + tracking de confiance', S: 'source guard seul' };
const PC = { '': '', H: ' ipv6 nd raguard attach-policy HOTES', R: ' ipv6 nd raguard attach-policy ROUTEUR', HT: ' ipv6 nd raguard attach-policy HOTES\n device-tracking attach-policy SUIVI', HTS: ' ipv6 nd raguard attach-policy HOTES\n device-tracking attach-policy SUIVI\n ipv6 source-guard attach-policy SOURCES', RM: ' ipv6 nd raguard attach-policy ROUTEUR\n device-tracking attach-policy MONTANT', S: ' ipv6 source-guard attach-policy SOURCES' };
W.eflPorts = (el, o = {}, solve = () => {}) => {
  let k = 0; const at = Object.assign({ 1: '', 5: '', 14: '', 17: '' }, o.start), v = {};
  el.innerHTML = `<div class="efl-g"><p class="efl-task" aria-live="polite"></p><div class="efl-tri">${PT.map(([n, p, h]) => `<label class="efl-fam"><b>${p}</b><span>${h}</span><select data-s="${n}">${Object.entries(PO).map(([a, t]) => `<option value="${a}" ${at[n] === a ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div><div class="efl-svc" aria-live="polite"></div><pre class="efl-cfg"></pre><div class="gfb"></div></div>`;
  const calc = () => { const L = mk(NET.sw({ 1: PC[at[1]], 5: PC[at[5]], 6: PC.HT, 14: PC[at[14]], 17: PC[at[17]] }, { steal: true })), A = E.api, g = L.c.h6['pc-lea'].gw; v.at = at; v.gw = g[0] ? g[0].from : null; v.ngw = g.length; v.net = A.ok(L, 'pc-lea', P + '80::34', 'tcp', 443); v.vol = L.c.steal[X.addr(P + '10::42')] === 'pc-inconnu'; v.spoof = A.spoof(L, 'pc-inconnu', P + '10::1234', P + '80::34').ok; v.b = L.c.bind['sw-acces01']; v.t = v.b.map(b => `${X.pad(b.o, 4)}${X.pad(X.txt(b.a), 36)}${X.pad(b.mac, 17)}${X.pad(b.ifn, 10)}${b.pl}`).join('\n') || '(table vide : aucun port n\'est suivi)'; };
  const draw = () => { calc(); $(el, '.efl-svc').innerHTML = [[`Passerelle de Léa : ${v.gw || 'aucune'}`, v.gw === 'rt-siege01' && v.ngw === 1], ['Léa ouvre la billetterie', v.net], ['L\'adresse de Hugo reste à Hugo', !v.vol], ['Source inventée bloquée au port 17', !v.spoof]].map(([t, y]) => `<span class="efl-st ${y ? 'ok' : 'no'}">${y ? '✓' : '✗'} ${t}</span>`).join(''); $(el, '.efl-cfg').textContent = v.t; taskOf(el, o, k, 'Chaque port a la bonne politique.'); };
  el.addEventListener('change', e => { const s = e.target.closest('[data-s]'); if (!s) return; at[s.dataset.s] = s.value; draw(); if (k < o.goals.length && o.goals[k].c(v)) { okFb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); draw(); } }); draw(); okFb(el, true, 'Le port 6, celui de Hugo, est déjà suivi. En bas : la table de liaisons, telle que le commutateur la remplit.');
};
})(typeof window !== 'undefined' ? window : globalThis);

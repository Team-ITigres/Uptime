/* Uptime — cours SD-Access, niveau CCIE : mini-jeux propres, branchés sur le simulateur.
   csterm : terminal guidé            csread : trouver l'information dans une vraie sortie      csdiag : incident injecté, sorties à consulter, cause à nommer
   csprom : ce que l'underlay promet  csrep  : compter les copies d'un flux                     csfail : une sortie meurt, qui s'en aperçoit ?
   csdoc  : dossier de conception, documents et décisions liées (module Design)
   Les verdicts viennent de l'état simulé ou comparent des index, jamais des libellés affichés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.CSD, E = G.ENGINE; // références gardées : le chargeur efface ENGINE ensuite
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s), dv = (...n) => Object.fromEntries(n.map(x => [x, {}]));
const FILM = [{ src: 'CAM-07', group: '239.10.7.1', mbps: 25, rcv: ['MUR-01', 'MUR-02'] }];
// Réseaux sains prêts à l'emploi ; une leçon peut y ajouter un défaut (fault) ou des commandes déjà tapées (run)
const NETS = {
  siege: { routers: dv('CP-01', 'BN-01', 'BN-02', 'IN-01', 'EN-01', 'EN-02', 'EN-03', 'FUS-01'), hosts: ['PC-LEA', 'PC-THOMAS', 'PC-HUGO', 'NVR-01', 'GTB-01', 'CAM-07', 'PORTIQUE'], flood: [1022] },
  bgp: { routers: dv('CP-01', 'BN-01', 'BN-02', 'IN-01', 'EN-01', 'EN-02', 'FUS-01'), hosts: ['PC-LEA', 'PC-THOMAS'], cpMode: { siege: 'bgp' } },
  ext: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'EN-02', 'EN-03', 'XN-01', 'PN-01'), hosts: ['NVR-01', 'GTB-01', 'CAM-07', 'CAM-P1', 'CAM-P2', 'BADGE-1', 'BADGE-2'] },
  head: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'EN-02', 'EN-03'), hosts: ['CAM-07', 'MUR-01', 'MUR-02'], mcast: { vn: 'IOT_VN', mode: 'headend' }, streams: FILM },
  native: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'EN-02', 'EN-03'), hosts: ['CAM-07', 'MUR-01', 'MUR-02'], mcast: { vn: 'IOT_VN', mode: 'native' }, streams: FILM },
  multi: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'MET-01', 'TC-01', 'BN-S1', 'EN-S1'), hosts: ['PC-LEA', 'NVR-01', 'PC-STADE', 'CAM-S1'], transit: true },
  fiab: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'MET-01', 'TC-01', 'FB-01'), hosts: ['PC-LEA', 'PC-VENTE', 'CAM-B1'], transit: true },
};
function net(o) {
  const base = NETS[o.net || 'siege'], L = E.createLab({ id: 'jeu', ...base, ...(o.hosts ? { routers: { ...base.routers, ...Object.fromEntries(o.hosts.map(h => [h, { kind: 'host' }])) } } : {}), fault: o.fault || null });
  L.quiet = true; for (const [n, c] of Object.entries(o.run || {})) { const S = E.session(L, n); if (!S.hostSh) S.mode = 'priv'; for (const l of c.split('\n')) E.exec(S, l); } for (const r of Object.values(L.R)) r.out.length = 0; L.ev = []; L.quiet = false; return L;
}

// ---------------------------------------------------------------- csterm : terminal guidé dans une leçon
// opts : { net, fault?, run?, hosts?, r: [équipements], try: [commandes], goals: [{ t, c(L, api, log) }], end }
W.csterm = (el, o = {}, solve = () => {}) => {
  const L = net(o), names = o.r, S = {}, buf = {}, log = [], hist = []; let cur = names[0], won = false, hp = -1; const ok = o.goals.map(() => false);
  for (const n of names) { S[n] = E.session(L, n); if (!S[n].hostSh) S[n].mode = 'priv'; buf[n] = []; }
  el.innerHTML = `<div class="game cs-g cs-term"><div class="cs-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="cs-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div>
    <div class="cs-tmw">${names.length > 1 ? `<div class="cs-tmt" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="cs-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="cs-tin"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
  const scr = $(el, '.cs-scr'), inp = $(el, '.cs-tin input');
  const draw = () => { scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join(''); scr.scrollTop = scr.scrollHeight; $(el, '.cs-tin span').textContent = E.prompt(S[cur]); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur)); };
  const put = (n, t) => { for (const l of String(t).split('\n')) buf[n].push([E.classify(l), l]); if (buf[n].length > 500) buf[n].splice(0, buf[n].length - 500); };
  const verify = () => { o.goals.forEach((g, i) => { if (!ok[i]) { try { ok[i] = !!g.c(L, E.api, log); } catch (e) { ok[i] = false; } } }); el.querySelectorAll('.cs-goals li').forEach((li, i) => li.classList.toggle('done', ok[i])); if (ok.every(Boolean) && !won) { won = true; fb(el, true, '<b>Bien joué.</b> ' + (o.end || '')); solve(); } };
  const run = l => { buf[cur].push(['cs-c', E.prompt(S[cur]) + l]); const r = E.exec(S[cur], l) || {}; if (r.clear) buf[cur] = []; if (r.out) put(cur, r.out); log.push({ r: cur, cmd: l.trim(), out: r.out || '' }); for (const n of names) { const x = L.R[n].out.splice(0); if (x.length) put(n, x.join('\n')); } draw(); verify(); };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; if (v.trim()) { hist.push(v); hp = -1; } run(v); }
    else if (e.key === 'Tab' && inp.value) { e.preventDefault(); const c = E.complete(S[cur], inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && !S[cur].hostSh) { e.preventDefault(); buf[cur].push(['cs-c', E.prompt(S[cur]) + inp.value + '?']); put(cur, E.help(S[cur], inp.value)); draw(); }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; } else if (e.key !== 'Shift') e.stopPropagation();
  });
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]'); if (t) { cur = t.dataset.t; draw(); inp.focus({ preventScroll: true }); } else if (c) { inp.value = o.try[+c.dataset.c]; inp.focus({ preventScroll: true }); } });
  draw(); verify(); fb(el, true, o.intro || 'Tape les commandes, ou clique une suggestion puis Entrée. « ? » affiche l\'aide.');
};
NS.saw = (cmd, re, r) => (L, A, log) => log.some(x => cmd.test(x.cmd) && (!r || x.r === r) && (!re || re.test(x.out)));

// ---------------------------------------------------------------- csread : cliquer la ligne qui répond
W.csread = (el, o = {}, solve = () => {}) => {
  const L = net(o), S = E.session(L, o.r); if (!S.hostSh) S.mode = 'priv'; const t = (E.exec(S, o.cmd).out || '').split('\n').slice(o.from || 0); while (t.length && !t[t.length - 1].trim()) t.pop(); const head = `${L.R[o.r].host}#${o.cmd}`;
  rounds(el, o.rounds, (b, r, done) => {
    b.innerHTML = `<p class="pickq">${r.q}</p><div class="cs-g"><div class="cs-rd"><div class="cs-c">${esc(head)}</div>${t.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<div>&nbsp;</div>').join('')}</div></div>`;
    b.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; const good = r.re.test(t[+x.dataset.i]); b.querySelectorAll('[data-i]').forEach(z => { z.disabled = true; if (r.re.test(t[+z.dataset.i])) z.classList.add('right'); }); if (!good) x.classList.add('wrong'); done(good, r.w); });
  }, solve, o.intro || 'Clique la ligne qui répond à la question.');
};

// ---------------------------------------------------------------- csdiag : consulter, puis conclure
W.csdiag = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = net({ net: o.net, ...r }), seen = new Set(), run = (n, c) => { const S = E.session(L, n); if (!S.hostSh) S.mode = 'priv'; return (E.exec(S, c).out || '').trimEnd() || '(aucune ligne)'; };
  b.innerHTML = `<div class="cs-g"><p class="pickq"><b>Incident.</b> ${r.p}</p><div class="cs-ev" role="group" aria-label="Commandes à consulter">${r.c.map(([n, c], i) => `<button type="button" data-c="${i}" aria-pressed="false"><b>${n}</b> ${esc(c)}</button>`).join('')}</div><pre class="cfgx cs-do" tabindex="0" aria-live="polite">Choisis une commande pour lire sa sortie.</pre><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => {
    const c = e.target.closest('[data-c]'), t = e.target.closest('[data-j]'); if (c) { const [n, cmd] = r.c[+c.dataset.c]; seen.add(c.dataset.c); b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === c)); $(b, '.cs-do').textContent = `${n}${L.R[n].kind === 'host' ? '$ ' : '#'}${cmd}\n${run(n, cmd)}`; return; }
    if (!t || b.dataset.lock) return; if (seen.size < 2) { fb(el, false, 'Pas de pari : recoupe au moins <b>deux</b> sorties avant de conclure.'); return; }
    b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w);
  });
}, solve, o.intro || 'Recoupe au moins deux sorties, puis désigne la cause.');

// ---------------------------------------------------------------- csprom : les promesses de l'underlay et ce qui repose dessus
W.csprom = (el, o = {}, solve = () => {}) => {
  const P = [['isis', 'IS-IS sur le lien', 'interface Te1/1/1 : ip router isis'], ['lo', 'Loopback0 annoncée', 'interface Loopback0 : ip router isis'], ['mtu', 'MTU de 9100', 'system mtu 9100'], ['pim', 'PIM sur le lien et la Loopback0', 'ip pim sparse-mode'], ['rp', 'Rendezvous point connu', 'ip pim rp-address 10.255.1.250'], ['ssm', 'Plage SSM connue', 'ip pim ssm default']];
  const GOAL = [['Fais passer un ping entre deux postes, et <b>rien de plus</b>.', ['isis', 'lo'], 'Deux réglages suffisent à l\'unicast de petite taille. C\'est pour cela qu\'une fabric mal née « marche » le jour de la recette.'], ['Ajoute ce qu\'il faut pour le <b>flooding de couche 2</b> et les gros paquets, sans le multicast natif.', ['isis', 'lo', 'mtu', 'pim', 'rp'], 'Le flooding voyage dans un groupe <b>ASM</b> : PIM, et un rendezvous point que tout le monde connaît.'], ['Prépare maintenant le <b>multicast natif</b> et les gros paquets, mais <b>pas</b> le flooding.', ['isis', 'lo', 'mtu', 'pim', 'ssm'], 'Le multicast natif utilise <b>SSM</b> : la source est connue, donc aucun rendezvous point dans l\'underlay. LAN Automation pose les deux, et tu n\'as plus à y penser.']];
  const on = new Set(); let g = 0; const L = net({ net: 'native', fault: X => { NS.B.flood(X.R['EN-01'], NS.POOLS[1022]); NS.B.flood(X.R['EN-02'], NS.POOLS[1022]); } });
  const apply = X => { const r = X.R['EN-02'], l = r.ifs['Te1/1/1'], z = r.ifs.Lo0; l.isis = on.has('isis'); z.isis = on.has('lo'); r.mtu = on.has('mtu') ? 9100 : 1500; l.pim = z.pim = on.has('pim') ? 'sparse' : null; r.mc.rp = on.has('rp') ? '10.255.1.250' : null; r.mc.ssm = on.has('ssm'); };
  el.innerHTML = '<div class="game cs-g"><p class="pickq" aria-live="polite"></p><div class="cs-gate" role="group" aria-label="Réglages d\'EN-02"></div><div class="cs-out2" aria-live="polite"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => {
    const X = NS.whatIf(L, apply), A = E.api, r = [['Petits paquets', A.ok(X, 'MUR-01', 'MUR-02')], ['Paquets de 1500 octets', A.ok(X, 'MUR-01', 'MUR-02', 1500)], ['Flooding de couche 2', A.flood(X, 'EN-01', 'EN-02', 8189).ok], ['Multicast natif', A.mflow(X, X.streams[0], 'MUR-02').ok]], G0 = GOAL[g];
    $(el, '.pickq').innerHTML = G0 ? `<b>Étape ${g + 1} sur 3.</b> ${G0[0]}` : '<b>Terminé.</b>'; $(el, '.cs-gate').innerHTML = P.map(([k, t, c]) => `<button type="button" data-k="${k}" aria-pressed="${on.has(k)}"><span>${t}</span><small><code>${c}</code></small></button>`).join(''); $(el, '.cs-out2').innerHTML = r.map(([t, x]) => `<div class="${x ? 'on' : ''}">${t}<small>${x ? 'fonctionne' : 'ne passe pas'}</small></div>`).join('');
    if (G0 && on.size === G0[1].length && G0[1].every(k => on.has(k))) { fb(el, true, G0[2]); g++; if (g === GOAL.length) solve(); $(el, '.pickq').innerHTML = GOAL[g] ? `<b>Étape ${g + 1} sur 3.</b> ${GOAL[g][0]}` : '<b>Terminé.</b> Six réglages, quatre services.'; }
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t) return; const k = t.dataset.k; if (on.has(k)) on.delete(k); else on.add(k); draw(); const f = $(el, `[data-k="${k}"]`); if (f) f.focus({ preventScroll: true }); }); draw(); fb(el, true, 'EN-02 est neuf. Active ses réglages un par un, et regarde ce qui se met à fonctionner.');
};

// ---------------------------------------------------------------- csrep : compter les copies
W.csrep = (el, o = {}, solve = () => {}) => {
  let n = 2, mode = 'head', won = false; const seen = new Set(), X = i => 110 + i * 130;
  el.innerHTML = '<div class="game cs-g"><div class="cs-gl"><label>Edge nodes abonnés <b data-n></b><input type="range" min="1" max="5" value="2" data-r aria-label="Nombre d\'edge nodes abonnés"></label><div class="cs-seg" role="group" aria-label="Mode"><button type="button" data-m="head">Head-end</button><button type="button" data-m="native">Natif</button></div></div><svg class="cs-sc" viewBox="0 0 740 250" role="img"></svg><p class="cs-stt" aria-live="polite"></p><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => {
    const up = mode === 'head' ? n : 1, s = $(el, 'svg'), dots = (x1, y1, x2, y2, k) => [...Array(k)].map((_, i) => { const f = (i + 1) / (k + 1); return `<circle cx="${x1 + (x2 - x1) * f}" cy="${y1 + (y2 - y1) * f}" r="7" style="fill:var(--cs-vx)"/>`; }).join('');
    s.innerHTML = `<line x1="110" y1="60" x2="370" y2="60" class="v"/>${[...Array(5)].map((_, i) => `<line x1="370" y1="84" x2="${X(i)}" y2="176" class="${i < n ? 'v' : ''}"/>`).join('')}<rect x="50" y="36" width="120" height="48" rx="10" class="bx on"/><text x="110" y="58">EN-03</text><text x="110" y="75" class="s">la caméra</text><rect x="310" y="36" width="120" height="48" rx="10" class="bx"/><text x="370" y="58">IN-01</text><text x="370" y="75" class="s">underlay</text>${dots(170, 60, 310, 60, up)}${[...Array(5)].map((_, i) => `${i < n ? dots(370, 84, X(i), 176, 1) : ''}<rect x="${X(i) - 52}" y="176" width="104" height="44" rx="10" class="bx ${i < n ? 'on' : ''}"/><text x="${X(i)}" y="203">${i < n ? 'écran' : '—'}</text>`).join('')}`; s.setAttribute('aria-label', `${up} copies sur le lien montant pour ${n} abonnés`);
    $(el, '[data-n]').textContent = n; el.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode)); $(el, '.cs-stt').innerHTML = `Lien montant d'EN-03 : <b>${up} copie${up > 1 ? 's' : ''}</b>, soit ${up * 25} Mb/s pour un film de 25 Mb/s. ${mode === 'head' ? 'EN-03 fabrique chaque copie lui-même, en unicast.' : 'C\'est IN-01 qui recopie, à l\'embranchement.'}`; seen.add(mode + n);
    if (!won && seen.has('head5') && seen.has('native5')) { won = true; fb(el, true, 'Cinq étages : <b>125 Mb/s contre 25</b>. En natif, le lien montant ne dépend plus du nombre d\'abonnés. En échange, tout l\'underlay doit savoir recopier.'); solve(); }
  };
  el.addEventListener('input', e => { if (e.target.matches('[data-r]')) { n = +e.target.value; draw(); } }); el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { mode = b.dataset.m; draw(); } }); draw(); fb(el, true, 'Monte à cinq abonnés dans chaque mode, et compare le lien montant.');
};

// ---------------------------------------------------------------- csfail : la même panne, deux plans de contrôle
W.csfail = (el, o = {}, solve = () => {}) => {
  const CASE = [['bgp', false, 'LISP/BGP, sans lien entre border nodes'], ['bgp', true, 'LISP/BGP, avec iBGP entre border nodes'], ['siege', false, 'LISP Pub/Sub']], done = new Set(); let c = 0, dead = false;
  const mk = () => { const [n, ib] = CASE[c]; return net({ net: n, fault: L => { if (ib) for (const [b, p, me] of [['BN-01', '10.50.9.2', '10.50.9.1'], ['BN-02', '10.50.9.1', '10.50.9.2']]) { const r = L.R[b]; r.vlans[3090] = 'IBGP'; r.ifs.Vl3090 = NS.mkIf('Vl3090', { ip: me, len: 30, vrf: 'CORP_VN' }); r.bgp.af.CORP_VN.nbr[p] = { as: 65010, act: true, shut: false, nhs: true }; } } }); };
  el.innerHTML = '<div class="game cs-g"><div class="cs-seg" role="group" aria-label="Plan de contrôle"></div><svg class="cs-sc" viewBox="0 0 740 260" role="img"></svg><div class="cs-gl"><button type="button" class="btn" data-x></button><p class="cs-stt" aria-live="polite"></p></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => {
    let L = mk(); if (dead) L = NS.whatIf(L, X => { X.R['BN-01'].bgp.af.CORP_VN.nbr['10.50.1.2'].shut = true; }); const ex = E.api.exits(L, 'PC-LEA'), fl = ex.map((b, k) => [b, NS.flow(L, 'PC-LEA', '10.60.10.30', { pick: k })]), ok = b => (fl.find(x => x[0] === b) || [0, null])[1], lost = fl.filter(x => !x[1].ok).length;
    $(el, '.cs-seg').innerHTML = CASE.map(([, , t], i) => `<button type="button" data-c="${i}" aria-pressed="${i === c}">${t}${done.has(i) ? ' ✓' : ''}</button>`).join(''); const N = { e: [120, 130], b1: [370, 60], b2: [370, 200], f: [620, 130] }, ln = (a, b, k) => `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}" class="${k}"/>`, bx = (k, t, s, x) => `<rect x="${N[k][0] - 62}" y="${N[k][1] - 24}" width="124" height="48" rx="10" class="bx ${x}"/><text x="${N[k][0]}" y="${N[k][1] - 2}">${t}</text><text x="${N[k][0]}" y="${N[k][1] + 15}" class="s">${s}</text>`;
    $(el, 'svg').innerHTML = (ex.includes('BN-01') ? ln('e', 'b1', 'v') : ln('e', 'b1', '')) + (ex.includes('BN-02') ? ln('e', 'b2', 'v') : ln('e', 'b2', '')) + (CASE[c][1] ? ln('b1', 'b2', 'c') : '') + ln('b1', 'f', dead ? '' : 'v') + ln('b2', 'f', 'v') + (dead ? '<text x="560" y="72" style="fill:var(--cs-r)">session eBGP tombée</text>' : '') + bx('e', 'EN-01', 'Léa', 'on') + bx('b1', 'BN-01', !ex.includes('BN-01') ? 'écarté' : ok('BN-01').ok ? 'sortie' : 'jette le trafic', 'bn') + bx('b2', 'BN-02', 'sortie', 'bn') + bx('f', 'FUS-01', 'vers l\'intranet', ''); $(el, 'svg').setAttribute('aria-label', `Sorties utilisées : ${ex.join(', ')}. Flux perdus : ${lost} sur ${ex.length}`);
    $(el, '[data-x]').textContent = dead ? 'Rétablir la session' : 'Couper la session de BN-01'; $(el, '.cs-stt').innerHTML = !dead ? 'EN-01 répartit ses flux entre les deux border nodes.' : lost ? '<b>Un flux sur deux est perdu.</b> EN-01 envoie toujours à BN-01 : personne ne lui a dit que sa sortie est morte.' : ex.length === 2 ? '<b>Rien n\'est perdu.</b> BN-01 reçoit encore du trafic, et le passe à BN-02 par le lien iBGP.' : '<b>Rien n\'est perdu.</b> BN-01 s\'est retiré du registre : EN-01 n\'utilise plus que BN-02.';
    if (dead && !done.has(c)) { done.add(c); fb(el, true, done.size === 3 ? 'Voilà toute la différence. En <b>Pub/Sub</b>, le registre dit la vérité sur les sorties. En <b>LISP/BGP</b>, il faut que les border nodes se rattrapent entre eux.' : 'Vu. Rejoue la même panne avec les autres plans de contrôle.'); if (done.size === 3) solve(); draw(); }
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-c]'); if (t) { c = +t.dataset.c; dead = false; draw(); } else if (e.target.closest('[data-x]')) { dead = !dead; draw(); } }); draw(); fb(el, true, 'Coupe la sortie de BN-01 dans chacun des trois cas. Que deviennent les flux de Léa ?');
};

// ---------------------------------------------------------------- csdoc : dossier de conception (module Design)
// opts : { docs: [[titre, HTML]], rounds: [{ q, o: [...], a, w }] } — les documents restent visibles ; toutes les propositions marchent, une seule respecte tout
W.csdoc = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="cs-g"><div class="cs-docs">${o.docs.map(([t, b]) => `<article class="cs-doc"><h5>${t}</h5>${b}</article>`).join('')}</div><div data-r></div></div>`;
  rounds($(el, '[data-r]'), o.rounds, (b, r, done) => { b.innerHTML = `<div class="cs-g"><p class="pickq">${r.q}</p><div class="cs-lay">${r.o.map((x, j) => `<button type="button" data-j="${j}"><b>${'ABCD'[j]}</b><span>${x}</span></button>`).join('')}</div></div>`; b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w); }); }, solve, o.intro || 'Lis les documents d\'abord. Toutes les propositions fonctionnent ; une seule respecte toutes les exigences.');
};
NS.NETS = NETS; NS.net = net;
})(typeof window !== 'undefined' ? window : globalThis);

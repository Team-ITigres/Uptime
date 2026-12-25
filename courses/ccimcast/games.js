/* Uptime — cours CCIE Multicast : mini-jeux propres. Tous s'appuient sur le vrai simulateur (G.XMC) ou sur ses règles : terminal guidé, lecture de sorties,
   incidents, laboratoire à boutons (chaque bouton tape une configuration), dissection d'un groupe IPv6, port d'accès, choix du RP, dossier de conception.
   Les verdicts comparent des index ou l'état simulé, jamais des libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.XMC, E = G.ENGINE, LABS = G.LABS, RT = G.ROUTER_SVG; // références gardées : le chargeur efface ENGINE et LABS ensuite
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);

// ---------------------------------------------------------------- réseau prêt à l'emploi : mission de départ, solution rejouée ou non, commandes en plus
const play = (L, m) => { for (const rn of Object.keys(m)) { const S = E.session(L, rn); if (L.R[rn].kind !== 'host') S.mode = 'priv'; for (const l of String(m[rn]).split('\n')) E.exec(S, l); } };
function net(o) {
  const lab = LABS.find(l => l.id === 'ccimcast-' + o.lab), L = E.createLab(lab); L.mute = true;
  if (o.solved) { const s = {}; for (const rn of lab.solOrder || Object.keys(lab.solution)) s[rn] = lab.solution[rn]; play(L, s); } if (o.run) play(L, o.run);
  const old = Date.now() - 754000; for (const k of Object.keys(L.st.t)) L.st.t[k] = old - (k.length * 577 % 90) * 1000; NS.compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.mute = false; return { L, lab };
}
// Sortie d'une commande, sans la légende d'une table multicast
function run(L, rn, c, full) { const S = E.session(L, rn); if (L.R[rn].kind !== 'host') S.mode = 'priv'; let t = (E.exec(S, c).out || '').split('\n'); const k = t.findIndex(l => /^\((\*|[\dA-F])/.test(l)); if (!full && /mroute/.test(c) && k > 0) t = t.slice(k); while (t.length && !t[t.length - 1].trim()) t.pop(); return t; }

// ---------------------------------------------------------------- xmcterm : terminal guidé dans une leçon
// opts : { lab, solved?, run?, r: ['R3', …], try: ['commande', …], goals: [{ t, c(L, api, log) }], end: texte }
W.xmcterm = (el, o = {}, solve = () => {}) => {
  const { L } = net(o), names = o.r, S = {}, buf = {}, log = []; let cur = names[0], won = false, hist = [], hp = -1; const ok = o.goals.map(() => false);
  for (const n of names) { S[n] = E.session(L, n); if (L.R[n].kind !== 'host') S[n].mode = 'priv'; buf[n] = []; }
  el.innerHTML = `<div class="game xmc-term"><div class="xmc-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="xmc-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div>
    <div class="xmc-tw">${names.length > 1 ? `<div class="xmc-tabs" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="xmc-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="xmc-in"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
  const scr = $(el, '.xmc-scr'), inp = $(el, 'input');
  const draw = () => { scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join(''); scr.scrollTop = scr.scrollHeight; $(el, '.xmc-in span').textContent = E.prompt(S[cur]); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur)); };
  const put = (n, t) => { for (const l of String(t).split('\n')) buf[n].push([E.classify(l), l]); if (buf[n].length > 600) buf[n].splice(0, buf[n].length - 600); };
  const check = () => { o.goals.forEach((g, i) => { if (!ok[i]) { try { ok[i] = !!g.c(L, E.api, log); } catch (e) { ok[i] = false; } } }); el.querySelectorAll('.xmc-goals li').forEach((li, i) => li.classList.toggle('done', ok[i])); if (ok.every(Boolean) && !won) { won = true; fb(el, true, '<b>Bien joué.</b> ' + (o.end || '')); solve(); } };
  const go = l => { buf[cur].push(['xmc-c', E.prompt(S[cur]) + l]); const r = E.exec(S[cur], l) || {}; if (r.clear) buf[cur] = []; if (r.out) put(cur, r.out); log.push({ r: cur, cmd: l.trim(), out: r.out || '' }); for (const n of names) { const x = L.R[n].out.splice(0); if (x.length) put(n, x.join('\n')); } draw(); check(); };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; if (v.trim()) { hist.push(v); hp = -1; } go(v); }
    else if (e.key === 'Tab' && inp.value) { e.preventDefault(); const c = E.complete(S[cur], inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && L.R[cur].kind !== 'host') { e.preventDefault(); buf[cur].push(['xmc-c', E.prompt(S[cur]) + inp.value + '?']); put(cur, E.help(S[cur], inp.value)); draw(); }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; }
    else if (e.key !== 'Shift') e.stopPropagation();
  });
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]'); if (t) { cur = t.dataset.t; draw(); inp.focus({ preventScroll: true }); } else if (c) { inp.value = o.try[+c.dataset.c]; inp.focus({ preventScroll: true }); } });
  draw(); check(); fb(el, true, o.intro || 'Tape les commandes, ou clique une suggestion puis Entrée. « ? » affiche l\'aide.');
};
// Le terminal guidé a-t-il affiché une sortie qui contient ce motif, après telle commande ?
NS.saw = (cmd, re, r) => (L, A, log) => log.some(x => cmd.test(x.cmd) && (!r || x.r === r) && (!re || re.test(x.out)));

// ---------------------------------------------------------------- xmcread : trouver l'information dans une vraie sortie
// opts : { lab, solved?, run?, r, cmd, from?: motif de première ligne, rounds: [{ q, re, w }] }
W.xmcread = (el, o = {}, solve = () => {}) => {
  const { L } = net(o); let t = run(L, o.r, o.cmd); if (o.from) { const i = t.findIndex(l => o.from.test(l)); if (i > 0) t = t.slice(i); } const pr = `${L.R[o.r].host}${L.R[o.r].kind === 'host' ? '$ ' : '#'}${o.cmd}`;
  rounds(el, o.rounds, (b, r, done) => {
    b.innerHTML = `<p class="pickq">${r.q}</p><div class="xmc-out"><div class="xmc-c">${esc(pr)}</div>${t.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<div>&nbsp;</div>').join('')}</div>`;
    b.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; const good = r.re.test(t[+x.dataset.i]); b.querySelectorAll('[data-i]').forEach(z => { z.disabled = true; if (r.re.test(t[+z.dataset.i])) z.classList.add('right'); }); if (!good) x.classList.add('wrong'); done(good, r.w); });
  }, solve, o.intro || 'Clique la ligne qui répond à la question.');
};

// ---------------------------------------------------------------- xmcdiag : un incident, des sorties à consulter, une cause (vraie panne injectée dans le simulateur)
W.xmcdiag = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const { L } = net(r), seen = new Set();
  b.innerHTML = `<div class="xmc-diag"><p class="pickq"><b>Incident.</b> ${r.p}</p><div class="xmc-dc" role="group" aria-label="Commandes à consulter">${r.c.map(([rn, c], i) => `<button type="button" data-c="${i}" aria-pressed="false"><b>${rn}#</b> ${esc(c)}</button>`).join('')}</div><pre class="cfgx xmc-do" aria-live="polite">Choisis une commande pour lire sa sortie.</pre><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => {
    const c = e.target.closest('[data-c]'), t = e.target.closest('[data-j]');
    if (c) { const [rn, cmd] = r.c[+c.dataset.c]; seen.add(c.dataset.c); c.classList.add('seen'); b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === c)); $(b, '.xmc-do').textContent = `${rn}#${cmd}\n${run(L, rn, cmd).join('\n') || '(aucune ligne)'}`; return; }
    if (!t || b.dataset.lock) return; if (!seen.size) { fb(el, false, 'Pas de pari à l\'aveugle : lis au moins une sortie avant de conclure.'); return; }
    b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w);
  });
}, solve, o.intro || 'Consulte les sorties utiles, puis désigne la cause.');

// ---------------------------------------------------------------- xmclab : un vrai réseau, des boutons qui tapent la configuration, des mesures
// opts : { lab, solved?, run?, sw: [{ n, o: [['Texte', { R2: 'commandes' }], …], s?: choix initial }], tb?: { cap, heads, rows(L, api) }, todo: [{ t, c(L, api, choix) }], say(L, api, choix) }
W.xmclab = (el, o = {}, solve = () => {}) => {
  const { L, lab } = net(o), st = o.sw.map(s => s.s || 0), ok = o.todo.map(() => false); let won = false, touched = false;
  el.innerHTML = `<div class="game xmc-lab"><div class="xmc-ctl">${o.sw.map((s, i) => `<div class="xmc-row"><span id="xmcl${i}">${s.n}</span><div class="xmc-seg" role="group" aria-labelledby="xmcl${i}">${s.o.map(([t], j) => `<button type="button" data-i="${i}" data-j="${j}">${t}</button>`).join('')}</div></div>`).join('')}</div>
    <svg viewBox="0 0 760 300" class="tsvg" role="img" aria-label="Réseau simulé et flux en cours"></svg><div class="xmc-cols"><table class="xmc-tb"></table><ol class="xmc-todo">${o.todo.map(t => `<li>${t.t}</li>`).join('')}</ol></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    E.drawTopo($(el, 'svg'), lab, L, null, RT, esc); el.querySelectorAll('svg [tabindex]').forEach(x => { x.removeAttribute('tabindex'); x.removeAttribute('role'); });
    el.querySelectorAll('[data-j]').forEach(b => b.setAttribute('aria-pressed', st[+b.dataset.i] === +b.dataset.j)); if (o.tb) $(el, '.xmc-tb').innerHTML = `<caption>${o.tb.cap}</caption><tr>${o.tb.heads.map(h => `<th>${h}</th>`).join('')}</tr>${o.tb.rows(L, E.api, st).map(r => `<tr>${r.map(c => c === true ? '<td class="y">oui</td>' : c === false ? '<td class="n">non</td>' : `<td>${c}</td>`).join('')}</tr>`).join('')}`; else $(el, '.xmc-tb').hidden = true;
    if (touched || o.first) o.todo.forEach((t, i) => { if (!ok[i]) ok[i] = !!t.c(L, E.api, st); }); el.querySelectorAll('.xmc-todo li').forEach((li, i) => li.classList.toggle('done', ok[i])); fb(el, true, o.say(L, E.api, st)); if (ok.every(Boolean) && !won) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (!b) return; const i = +b.dataset.i, j = +b.dataset.j; if (st[i] === j) return; st[i] = j; touched = true; L.mute = true; play(L, Object.fromEntries(Object.entries(o.sw[i].o[j][1]).map(([r, c]) => [r, 'configure terminal\n' + c + '\nend']))); L.mute = false; draw(); });
  draw();
};

// ---------------------------------------------------------------- xmcaddr : disséquer (et composer) une adresse de groupe IPv6
// opts : { start, ask: [{ t, c(d) }] } ; d = { g, flags, scope, ssm, rp, mac }
const parse = s => { const g = NS.p6(s); if (!g || !NS.isMc6(g)) return null; const rp = NS.embedded(g); return { g, fl: parseInt(g[2], 16), scope: NS.scopeOf(g), ssm: NS.isSsm6(g), rp: rp ? NS.f6(rp) : null, mac: NS.mac6(g) }; };
W.xmcaddr = (el, o = {}, solve = () => {}) => {
  let k = 0; el.innerHTML = `<div class="game xmc-addr"><p class="pickq" aria-live="polite"></p><div class="xmc-ain"><input value="${o.start}" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Adresse de groupe IPv6"></div><div class="xmc-hex" aria-hidden="true"></div><p class="xmc-key"><span>rouge : drapeaux</span><span>vert : portée</span><span>trait bleu : 32 bits copiés dans la MAC</span><span>trait sarcelle : RP embarqué</span></p><table class="xmc-tb"></table><div class="gfb" aria-live="polite"></div></div>`; const inp = $(el, 'input');
  const draw = () => {
    const d = parse(inp.value), T = $(el, '.xmc-tb'), H = $(el, '.xmc-hex'); $(el, '.pickq').innerHTML = k < o.ask.length ? `<b>${k + 1}/${o.ask.length}</b> ${o.ask[k].t}` : 'Toutes les adresses sont trouvées.';
    if (!d) { H.innerHTML = ''; T.innerHTML = ''; fb(el, false, 'Tape une adresse IPv6 complète qui commence par <code>ff</code>.'); return; }
    H.innerHTML = [...d.g].map((c, i) => `<i class="${i === 2 ? 'fl' : i === 3 ? 'sc' : ''} ${i > 23 ? 'mac' : ''} ${d.rp && i > 3 && i < 24 ? 'rp' : ''}">${c}</i>`).join('');
    const F = [d.fl & 4 ? 'R (RP embarqué)' : '', d.fl & 2 ? 'P (préfixe unicast)' : '', d.fl & 1 ? 'T (temporaire)' : ''].filter(Boolean).join(', ') || 'aucun : adresse permanente'; T.innerHTML = [['Drapeaux', F], ['Portée', `${d.scope.toString(16).toUpperCase()}, ${NS.SCOPE[d.scope.toString(16)] || 'définie par l\'administrateur'}`], ['Modèle', d.scope <= 2 ? 'local : jamais routé' : d.ssm ? 'SSM : pas de RP' : d.rp ? `ASM, RP écrit dans l'adresse : <code>${d.rp}</code>` : 'ASM : il faut un RP'], ['MAC Ethernet', `<code>${d.mac}</code>`]].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('');
    if (k < o.ask.length && o.ask[k].c(d)) { const w = o.ask[k].w; k++; draw(); fb(el, true, '<b>Trouvé.</b> ' + w); if (k === o.ask.length) solve(); } else fb(el, true, k < o.ask.length ? 'Modifie l\'adresse : la lecture change à chaque frappe.' : 'Tu peux continuer à essayer d\'autres adresses.');
  }; inp.addEventListener('input', draw); inp.addEventListener('keydown', e => e.stopPropagation()); draw();
};

// ---------------------------------------------------------------- xmcport : ip igmp profile et max-groups, port d'accès par port d'accès
// opts : { want: [groupes demandés dans l'ordre], need: [reçus], ban: [refusés] }
W.xmcport = (el, o = {}, solve = () => {}) => {
  const st = { act: 'deny', a: '239.10.1.0', b: '239.10.1.255', max: 1, over: 'deny' }; let won = false;
  el.innerHTML = `<div class="game xmc-port"><p class="pickq">${o.q}</p><div class="xmc-ctl"><div class="xmc-row"><span>Action du profil</span><div class="xmc-seg" role="group" aria-label="Action du profil"><button type="button" data-k="act" data-v="deny">aucune (deny)</button><button type="button" data-k="act" data-v="permit">permit</button></div></div><div class="xmc-row"><span>range</span><div class="xmc-in2"><input data-f="a" value="${st.a}" aria-label="Début de plage" spellcheck="false"><input data-f="b" value="${st.b}" aria-label="Fin de plage" spellcheck="false"></div></div><div class="xmc-row"><span>max-groups</span><div class="xmc-in2"><input type="number" min="0" max="8" data-f="max" value="1" aria-label="Nombre maximal de groupes"></div><div class="xmc-seg" role="group" aria-label="Action au dépassement"><button type="button" data-k="over" data-v="deny">action deny</button><button type="button" data-k="over" data-v="replace">action replace</button></div></div></div><pre class="cfgx"></pre><table class="xmc-tb"></table><div class="gfb" aria-live="polite"></div></div>`;
  const draw = first => {
    const a = NS.ip2n(st.a), b = NS.ip2n(st.b), good = NS.isMc(a) && NS.isMc(b) && b >= a, pr = { act: st.act, rg: good ? [[a, b]] : [] }, L = { R: { SW: { kind: 'switch', prof: { 10: pr }, ports: [{ p: 'Gi1/0/11', to: 'H', flt: '10', max: st.max, act: st.over }] } } }, w = NS.wants(L, { name: 'H', want: o.want.map(g => ({ g })) }).map(x => x.g);
    $(el, 'pre').textContent = `ip igmp profile 10\n${st.act === 'permit' ? ' permit\n' : ''} range ${st.a} ${st.b}\ninterface GigabitEthernet1/0/11\n ip igmp filter 10\n ip igmp max-groups ${st.max}${st.over === 'replace' ? '\n ip igmp max-groups action replace' : ''}`; el.querySelectorAll('[data-k]').forEach(x => x.setAttribute('aria-pressed', st[x.dataset.k] === x.dataset.v));
    $(el, '.xmc-tb').innerHTML = `<caption>Demandes de l'écran, dans l'ordre</caption><tr><th>Groupe</th><th>Profil</th><th>Reçu</th></tr>${o.want.map(g => `<tr><td><code>${g}</code></td><td>${NS.profOk(pr, NS.ip2n(g)) ? 'accepté' : 'refusé'}</td>${w.includes(g) ? '<td class="y">oui</td>' : '<td class="n">non</td>'}</tr>`).join('')}`; const ok = o.need.every(g => w.includes(g)) && o.ban.every(g => !w.includes(g)) && st.max > 0 && st.max <= o.need.length;
    if (!good) return fb(el, false, 'La plage doit aller d\'une adresse de groupe à une autre, plus haute ou égale.'); if (first) return fb(el, true, 'Règle le port, et regarde ce que l\'écran obtient.'); if (ok && !won) { won = true; solve(); }
    fb(el, ok, ok ? `<b>Port réglé.</b> ${o.w}` : st.act === 'deny' ? 'Sans le mot <code>permit</code>, le profil <b>refuse</b> la plage… et laisse passer tout le reste.' : o.ban.some(g => w.includes(g)) ? 'Un groupe interdit passe encore : resserre la plage.' : st.max > o.need.length ? 'Le compte y est, mais la limite est plus large que nécessaire.' : 'Il manque une image : compte les groupes que le port accepte.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { st[b.dataset.k] = b.dataset.v; draw(); } }); el.addEventListener('input', e => { const f = e.target.dataset.f; if (!f) return; st[f] = f === 'max' ? Math.max(0, +e.target.value || 0) : e.target.value.trim(); draw(); }); el.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') e.stopPropagation(); }); draw(true);
};

// ---------------------------------------------------------------- xmcmap : quel RP pour ce groupe ? (les règles d'IOS XE, calculées)
// rounds : [{ g, m: [{ rp, how: 's'|'o'|'a'|'b', r: 'plage/len', pr? }], w }]
const HOW = { s: 'statique', o: 'statique override', a: 'Auto-RP', b: 'BSR' };
function winner(r) { const g = NS.ip2n(r.g), L = r.m.map((x, i) => { const [p, l] = x.r.split('/'); return { ...x, i, l: +l, v: NS.ip2n(x.rp), hit: NS.netOf(g, NS.len2mask(+l)) === NS.ip2n(p) }; }).filter(x => x.hit), top = l => l.length ? l.reduce((a, b) => b.v > a.v ? b : a) : null, o = top(L.filter(x => x.how === 'o')); if (o) return o.i; const d = L.filter(x => 'ab'.includes(x.how)).sort((a, b) => b.l - a.l || (a.pr || 0) - (b.pr || 0) || b.v - a.v)[0]; return (d || top(L)).i; }
NS.rpWinner = winner;
W.xmcmap = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const a = winner(r); b.innerHTML = `<div class="xmc-map"><p class="pickq">Quel RP ce routeur retient-il pour <b>${r.g}</b> ?</p><div class="xmc-ms">${r.m.map((x, i) => `<button type="button" class="opt" data-j="${i}"><b>${x.rp}</b><span>${HOW[x.how]}, plage ${x.r}${x.pr != null ? `, priorité ${x.pr}` : ''}</span></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, i) => { x.disabled = true; if (i === a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === a, r.w); });
}, solve, o.intro || 'Élimine d\'abord les plages qui ne contiennent pas le groupe.');

// ---------------------------------------------------------------- xmcdesign : dossier de conception, décisions liées, une seule respecte tout
// opts : { docs: [{ t, h }], q: [{ q, o: [[texte, pourquoi], …], a }] } ; « pourquoi » cite la phrase du dossier qui écarte ou retient la proposition
W.xmcdesign = (el, o = {}, solve = () => {}) => {
  let k = 0, d = 0, pick = null, score = 0, locked = false; el.innerHTML = '<div class="game xmc-des"><div class="xmc-seg xmc-dt" role="tablist" aria-label="Documents"></div><div class="xmc-doc" tabindex="0"></div><p class="xmc-dn" aria-live="polite"></p><div class="xmc-q"></div><div class="gfb" aria-live="polite"></div></div>';
  const docs = () => { $(el, '.xmc-dt').innerHTML = o.docs.map((x, i) => `<button type="button" role="tab" data-d="${i}" aria-pressed="${i === d}" aria-selected="${i === d}">${x.t}</button>`).join(''); $(el, '.xmc-doc').innerHTML = o.docs[d].h; };
  const ask = () => {
    const q = o.q[k]; $(el, '.xmc-dn').textContent = `Décision ${k + 1} sur ${o.q.length}. Une réponse validée ne se change plus.`;
    $(el, '.xmc-q').innerHTML = `<p class="pickq">${q.q}</p><div class="pickopts">${q.o.map((x, j) => `<button type="button" class="opt ${locked ? j === q.a ? 'right' : j === pick ? 'wrong' : '' : ''}" data-j="${j}" aria-pressed="${pick === j}" ${locked ? 'disabled' : ''}>${x[0]}</button>`).join('')}</div>${locked ? `<ul class="xmc-why">${q.o.map((x, j) => `<li class="${j === q.a ? 'ok' : ''}"><b>${x[0]}</b><br>${x[1]}</li>`).join('')}</ul>` : ''}<button type="button" class="btn" data-go ${pick == null ? 'disabled' : ''}>${!locked ? 'Valider la décision' : k < o.q.length - 1 ? 'Décision suivante' : 'Voir le bilan'}</button>`;
  };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-d]'), j = e.target.closest('[data-j]'); if (t) { d = +t.dataset.d; docs(); return; } if (j && !locked) { pick = +j.dataset.j; ask(); const n = $(el, `[data-j="${pick}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (!e.target.closest('[data-go]') || pick == null) return; if (!locked) { locked = true; const ok = pick === o.q[k].a; if (ok) score++; ask(); fb(el, ok, ok ? '<b>Décision tenable.</b> Elle respecte toutes les phrases du dossier.' : '<b>Ça fonctionnerait, mais pas ici.</b> Une phrase du dossier l\'interdit : elle est citée ci-dessus.'); return; }
    if (k < o.q.length - 1) { k++; pick = null; locked = false; ask(); fb(el, true, 'Relis les documents si besoin : ils restent ouverts.'); return; } $(el, '.xmc-q').innerHTML = ''; $(el, '.xmc-dn').textContent = 'Dossier terminé.'; fb(el, true, `<b>${score} décision${score > 1 ? 's' : ''} sur ${o.q.length}.</b> ${o.end || ''}`); solve(score / o.q.length);
  }); docs(); ask(); fb(el, true, o.intro || 'Lis tous les documents avant la première décision.');
};
})(typeof window !== 'undefined' ? window : globalThis);

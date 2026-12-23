/* Uptime — cours Multicast : mini-jeux propres (débit unicast/broadcast/multicast, adresses MAC de groupe, RPF, arbre PIM pas à pas,
   DR et querier, lecture de sorties réelles, rôle d'un routeur, DF en bidir) et mini-terminal guidé branché sur le vrai simulateur.
   Les verdicts sont calculés par une règle ou lus dans l'état simulé, et comparent des index, jamais des libellés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.ENMC, E = G.ENGINE, LABS = G.LABS; // références gardées : le chargeur efface ENGINE et LABS ensuite
const { rounds, fb, shuffle, esc } = K;
const $ = (r, s) => r.querySelector(s);
const keyClick = (root, sel, fn) => { const h = e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(t); }; root.addEventListener('click', h); root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest(sel) && e.target.tagName !== 'BUTTON') { e.preventDefault(); h(e); } }); };

// ---------------------------------------------------------------- réseau prêt à l'emploi : mission de départ, solution rejouée ou non, commandes en plus
function net(o) {
  const lab = LABS.find(l => l.id === 'encmcast-' + o.lab), L = E.createLab(lab); L.mute = true;
  const play = m => { for (const rn of Object.keys(m)) { const S = E.session(L, rn); if (L.R[rn].kind !== 'host') S.mode = 'priv'; for (const l of String(m[rn]).split('\n')) E.exec(S, l); } };
  if (o.solved) { const s = {}; for (const rn of lab.solOrder || Object.keys(lab.solution)) s[rn] = lab.solution[rn]; play(s); }
  if (o.run) play(o.run);
  const old = Date.now() - 754000; for (const k of Object.keys(L.st.t)) L.st.t[k] = old - (k.length * 577 % 90) * 1000; NS.compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0; L.mute = false; return { L, lab };
}

// ---------------------------------------------------------------- mcterm : terminal guidé dans une leçon
// opts : { lab, solved?, run?, r: ['R3', …], try: ['commande', …], goals: [{ t, c(L, api, log) }], end: texte }
W.mcterm = (el, o = {}, solve = () => {}) => {
  const { L } = net(o), names = o.r, S = {}, buf = {}, log = []; let cur = names[0], won = false, hist = [], hp = -1; const ok = o.goals.map(() => false);
  for (const n of names) { S[n] = E.session(L, n); if (L.R[n].kind !== 'host') S[n].mode = 'priv'; buf[n] = []; }
  el.innerHTML = `<div class="game mc-term"><div class="mc-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="mc-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div>
    <div class="mc-tw">${names.length > 1 ? `<div class="mc-tabs" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="mc-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="mc-in"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
  const scr = $(el, '.mc-scr'), inp = $(el, 'input');
  const draw = () => { scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join(''); scr.scrollTop = scr.scrollHeight; $(el, '.mc-in span').textContent = E.prompt(S[cur]); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur)); };
  const put = (n, t) => { for (const l of String(t).split('\n')) buf[n].push([E.classify(l), l]); if (buf[n].length > 600) buf[n].splice(0, buf[n].length - 600); };
  const check = () => { o.goals.forEach((g, i) => { if (!ok[i]) { try { ok[i] = !!g.c(L, E.api, log); } catch (e) { ok[i] = false; } } }); el.querySelectorAll('.mc-goals li').forEach((li, i) => li.classList.toggle('done', ok[i])); if (ok.every(Boolean) && !won) { won = true; fb(el, true, '<b>Bien joué.</b> ' + (o.end || '')); solve(); } };
  const run = l => { buf[cur].push(['mc-c', E.prompt(S[cur]) + l]); const r = E.exec(S[cur], l) || {}; if (r.clear) buf[cur] = []; if (r.out) put(cur, r.out); log.push({ r: cur, cmd: l.trim(), out: r.out || '' }); for (const n of names) { const x = L.R[n].out.splice(0); if (x.length) put(n, x.join('\n')); } draw(); check(); };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; if (v.trim()) { hist.push(v); hp = -1; } run(v); }
    else if (e.key === 'Tab' && inp.value) { e.preventDefault(); const c = E.complete(S[cur], inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && L.R[cur].kind !== 'host') { e.preventDefault(); buf[cur].push(['mc-c', E.prompt(S[cur]) + inp.value + '?']); put(cur, E.help(S[cur], inp.value)); draw(); }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; }
    else if (e.key !== 'Shift') e.stopPropagation();
  });
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]'); if (t) { cur = t.dataset.t; draw(); inp.focus({ preventScroll: true }); } else if (c) { inp.value = o.try[+c.dataset.c]; inp.focus({ preventScroll: true }); } });
  draw(); check(); fb(el, true, o.intro || 'Tape les commandes, ou clique une suggestion puis Entrée. « ? » affiche l\'aide.');
};
// Le terminal guidé a-t-il affiché une sortie qui contient ce motif, après telle commande ?
NS.saw = (cmd, re, r) => (L, A, log) => log.some(x => cmd.test(x.cmd) && (!r || x.r === r) && (!re || re.test(x.out)));

// ---------------------------------------------------------------- mcread : trouver l'information dans une vraie sortie
// opts : { lab, solved?, run?, r, cmd, from?: motif de première ligne, rounds: [{ q, re, w }] }
W.mcread = (el, o = {}, solve = () => {}) => {
  const { L } = net(o), S = E.session(L, o.r); if (L.R[o.r].kind !== 'host') S.mode = 'priv'; let t = (E.exec(S, o.cmd).out || '').split('\n'); if (o.from) { const i = t.findIndex(l => o.from.test(l)); if (i > 0) t = t.slice(i); } while (t.length && !t[t.length - 1].trim()) t.pop();
  const pr = `${L.R[o.r].host}#${o.cmd}`;
  rounds(el, o.rounds, (b, r, done) => {
    b.innerHTML = `<p class="pickq">${r.q}</p><div class="mc-out"><div class="mc-c">${esc(pr)}</div>${t.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<div>&nbsp;</div>').join('')}</div>`;
    b.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; const good = r.re.test(t[+x.dataset.i]); b.querySelectorAll('[data-i]').forEach(z => { z.disabled = true; if (r.re.test(t[+z.dataset.i])) z.classList.add('right'); }); if (!good) x.classList.add('wrong'); done(good, r.w); });
  }, solve, o.intro || 'Clique la ligne qui répond à la question.');
};

// ---------------------------------------------------------------- mcflood : combien de copies ?
W.mcflood = (el, o = {}, solve = () => {}) => {
  const M = { u: 'Unicast', b: 'Broadcast', m: 'Multicast' }; let mode = 'u', n = 12, won = false; const seen = new Set();
  el.innerHTML = `<div class="game mc-flood"><div class="mc-fc"><div class="mc-seg" role="group" aria-label="Mode de diffusion">${Object.entries(M).map(([k, t]) => `<button type="button" data-m="${k}">${t}</button>`).join('')}</div><label>Écrans abonnés : <b class="mc-n"></b><input type="range" min="1" max="200" value="12"></label></div>
    <svg viewBox="0 0 680 250" role="img" aria-label="Charge de chaque lien selon le mode de diffusion"></svg><div class="gfb" aria-live="polite"></div></div>`;
  const svg = $(el, 'svg'), F = 6;
  const draw = () => {
    const src = mode === 'u' ? n * F : F, wan = mode === 'b' ? 0 : src, idle = mode === 'b' ? F : 0, col = v => v === 0 ? 'z' : v > 900 ? 'x' : v > 100 ? 'w' : 'g', th = v => v === 0 ? 2 : Math.min(26, 3 + Math.sqrt(v) * .62);
    const ln = (x1, y1, x2, y2, v, t, dy = -18) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="mc-l ${col(v)}" stroke-width="${th(v).toFixed(1)}"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + dy}" class="mc-v">${v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + ' Gbit/s' : v + ' Mbit/s'}</text>${t || ''}`;
    svg.innerHTML = ln(86, 125, 220, 125, src) + ln(270, 125, 410, 125, wan) + ln(460, 110, 580, 60, mode === 'b' ? 0 : F) + ln(460, 140, 580, 200, idle, '', 28)
      + `<rect x="18" y="98" width="70" height="54" rx="10" class="mc-bx"/><text x="53" y="130" class="mc-t">ENC01</text>` + [['R1', 245], ['R3', 435]].map(([t, x]) => `<circle cx="${x}" cy="125" r="26" class="mc-bx"/><text x="${x}" y="130" class="mc-t">${t}</text>`).join('')
      + `<rect x="582" y="34" width="86" height="50" rx="10" class="mc-bx ${mode === 'b' ? '' : 'on'}"/><text x="625" y="57" class="mc-t">${n} écran${n > 1 ? 's' : ''}</text><text x="625" y="74" class="mc-s">${mode === 'b' ? 'rien reçu' : 'image OK'}</text><rect x="582" y="176" width="86" height="50" rx="10" class="mc-bx ${mode === 'b' ? 'ko' : ''}"/><text x="625" y="199" class="mc-t">caisses</text><text x="625" y="216" class="mc-s">${mode === 'b' ? 'dérangées*' : 'tranquilles'}</text>`;
    $(el, '.mc-n').textContent = n; el.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode)); if (n >= 100) seen.add(mode);
    const tx = { u: `L'encodeur envoie <b>une copie par écran</b> : ${n} × ${F} Mbit/s. Au-delà de 166 écrans, un port gigabit est saturé.`, b: 'Une seule copie, mais un broadcast <b>ne franchit pas les routeurs</b> : le stade ne reçoit rien. Et sur son propre LAN, il dérange tout le monde (*représenté ici par les caisses).', m: `<b>Une seule copie par lien</b>, dupliquée au plus tard. ${n} écran${n > 1 ? 's' : ''} ou un seul : 6 Mbit/s partout, et rien sur les branches sans abonné.` }[mode];
    if (seen.size === 3 && !won) { won = true; solve(); } fb(el, true, tx + (won ? ' <b>Tu as comparé les trois modes.</b>' : ` Monte à 100 écrans ou plus dans chaque mode (${seen.size}/3).`));
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { mode = b.dataset.m; draw(); } }); $(el, 'input').addEventListener('input', e => { n = +e.target.value; draw(); }); draw();
};

// ---------------------------------------------------------------- mcmac : adresse de groupe → adresse MAC, et ses collisions
W.mcmac = (el, o = {}, solve = () => {}) => {
  const base = NS.ip2n(o.g || '239.10.1.1'), want = NS.mcMac(base); let won = false;
  el.innerHTML = `<div class="game mc-mac"><p class="pickq">Trouve une <b>autre</b> adresse de groupe qui partage l'adresse MAC de <code>${NS.n2ip(base)}</code>.</p><div class="mc-mrow"><span>${NS.n2ip(base)}</span><div class="mc-bits" data-b="0"></div><code>${want}</code></div>
    <div class="mc-mrow"><label>Groupe <input value="${NS.n2ip(base)}" spellcheck="false" inputmode="decimal" aria-label="Adresse de groupe à essayer"></label><div class="mc-bits" data-b="1"></div><code class="mc-my"></code></div><p class="mc-lg2"><i class="f"></i> 1110 : multicast <i class="l"></i> 5 bits perdus <i class="k"></i> 23 bits copiés dans la MAC</p><div class="gfb" aria-live="polite"></div></div>`;
  const bin = n => [...n.toString(2).padStart(32, '0')].map((c, i) => `<i class="${i < 4 ? 'f' : i < 9 ? 'l' : 'k'}${i % 8 === 7 ? ' e' : ''}">${c}</i>`).join('');
  $(el, '[data-b="0"]').innerHTML = bin(base); const inp = $(el, 'input');
  const draw = () => {
    const n = NS.ip2n(inp.value.trim()), my = $(el, '.mc-my'), b = $(el, '[data-b="1"]'); if (n == null || !NS.isMc(n)) { b.innerHTML = ''; my.textContent = '…'; my.className = 'mc-my'; fb(el, n == null, n == null ? 'Tape une adresse complète, de 224.0.0.0 à 239.255.255.255.' : 'Ce n\'est pas une adresse multicast : le premier octet va de 224 à 239.'); return; }
    const m = NS.mcMac(n), ok = m === want; b.innerHTML = bin(n); my.textContent = m; my.className = 'mc-my ' + (ok ? 'ok' : '');
    if (n === base) fb(el, true, 'Même adresse, forcément la même MAC. Change un ou plusieurs des 5 bits <b>perdus</b> : le dernier du premier octet n\'en fait pas partie, regarde les couleurs.');
    else if (ok) { fb(el, true, `<b>Collision trouvée.</b> ${NS.n2ip(n)} et ${NS.n2ip(base)} donnent toutes deux ${m}. 5 bits perdus : 2⁵ = <b>32 groupes par adresse MAC</b>. Un commutateur qui filtre sur la MAC ne sait pas les distinguer, d'où l'intérêt de choisir des groupes qui ne se recouvrent pas.`); if (!won) { won = true; solve(); } }
    else fb(el, false, 'La MAC diffère : tu as changé un des 23 bits copiés. Essaie de ne modifier que le premier octet, ou d\'ajouter 128 au deuxième.');
  };
  inp.addEventListener('input', draw); draw();
};

// ---------------------------------------------------------------- mcrpf : accepter ou jeter le paquet ?
const rt = s => { const [a, l] = s.split('/'); return { p: NS.ip2n(a), m: NS.len2mask(+l), len: +l }; };
// Même règle que le simulateur : préfixe le plus long dans chaque table, puis plus petite distance entre les tables
function rpfOf(r) { const ip = NS.ip2n(r.s), b = l => (l || []).map(x => ({ ...rt(x[0]), ifn: x[1], ad: x[2] })).filter(x => NS.netOf(ip, x.m) === x.p).sort((x, y) => y.len - x.len)[0], u = b(r.u), m = b(r.m); return m && (!u || m.ad <= u.ad) ? m : u; }
W.mcrpf = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const f = rpfOf(r), row = x => `<tr><td><code>${x[0]}</code></td><td>${x[1]}</td><td>${x[2]}</td></tr>`, ifs = ['Gi1', 'Gi2', 'Gi3'];
  b.innerHTML = `<div class="mc-rpf"><svg viewBox="0 0 330 210" role="img" aria-label="Le paquet arrive sur ${r.i}">${ifs.map((n, k) => { const [x, y] = [[60, 40], [60, 170], [290, 105]][k]; return `<line x1="${x}" y1="${y}" x2="170" y2="105" class="mc-l ${n === r.i ? 'g' : 'z'}" stroke-width="${n === r.i ? 6 : 3}"/><text x="${x}" y="${y + (k === 0 ? -10 : 24)}" class="mc-t">${n}</text>`; }).join('')}<circle cx="170" cy="105" r="30" class="mc-bx"/><text x="170" y="110" class="mc-t">R3</text>${(() => { const [x, y] = { Gi1: [105, 67], Gi2: [105, 143], Gi3: [240, 105] }[r.i]; return `<g class="mc-pk"><rect x="${x - 47}" y="${y - 13}" width="94" height="26" rx="13"/><text x="${x}" y="${y + 4}">${r.s}</text></g>`; })()}</svg>
    <div><p class="pickq">Un paquet de <b>${r.s}</b> vers <b>${r.g}</b> arrive sur <b>${r.i}</b>. Que fait R3 ?</p><table class="mc-tb"><caption>Routes unicast</caption><tr><th>Réseau</th><th>Sortie</th><th>Distance</th></tr>${r.u.map(row).join('')}</table>${r.m ? `<table class="mc-tb"><caption>ip mroute</caption><tr><th>Réseau</th><th>Vers</th><th>Distance</th></tr>${r.m.map(row).join('')}</table>` : ''}<div class="pickopts yn"><button type="button" class="opt" data-j="1">Il l'accepte</button><button type="button" class="opt" data-j="0">Il le jette</button></div></div></div>`;
  const good = f && f.ifn === r.i ? 1 : 0;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (+x.dataset.j === good) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === good, r.w); });
}, solve, o.intro || 'Quelle interface R3 utiliserait-il pour <b>répondre</b> à la source ? Le paquet doit arriver par celle-là.');

// ---------------------------------------------------------------- mctree : PIM sparse mode, message par message
const TN = { ENC: [50, 200, 'ENC01'], R1: [170, 200, 'R1'], R2: [340, 60, 'R2 · RP'], R3: [510, 200, 'R3'], ECR: [630, 200, 'ECRAN'] };
const TS = [
  { a: 'ECR', q: 'L\'écran s\'allume et veut 239.10.1.1. Qui parle en premier ?', l: ['ECR', 'R3'], t: 'rapport IGMP', w: 'L\'écran envoie un <b>rapport IGMP</b> sur son réseau local. R3 note : « Gi3 a un abonné ».', no: 'Tant que personne n\'est abonné, aucun routeur ne demande rien.' },
  { a: 'R3', q: 'R3 a un abonné, mais ignore où est la source. Qui agit, et vers qui ?', l: ['R3', 'R2'], t: '(*,G) Join', w: 'R3 envoie un <b>Join (*,G)</b> vers le seul point connu de tous : le RP. L\'<b>arbre partagé</b> existe, encore vide.', no: 'C\'est au routeur de l\'abonné de bâtir l\'arbre partagé.' },
  { a: 'R1', q: 'L\'encodeur émet ses premières images. Qui prévient le RP ?', l: ['R1', 'R2'], t: 'Register (unicast)', w: 'R1, premier routeur de la source, emballe les images dans des messages <b>Register</b> envoyés en <b>unicast</b> au RP. Le RP les déballe et les fait descendre l\'arbre partagé.', no: 'La source n\'envoie rien de spécial : c\'est son routeur qui la déclare.' },
  { a: 'R2', q: 'Le RP reçoit des images emballées, ce qui coûte du processeur. Que fait-il, vers la source ?', l: ['R2', 'R1'], t: '(S,G) Join', w: 'Le RP envoie un <b>Join (S,G)</b> vers la source : les images arriveront nativement.', no: 'Celui qui veut du natif, c\'est celui qui déballe.' },
  { a: 'R2', q: 'Les images arrivent en natif au RP. Qui fait cesser l\'emballage ?', l: ['R2', 'R1'], t: 'Register-Stop', w: 'Le RP répond <b>Register-Stop</b>. R1 cesse d\'emballer, et n\'envoie plus que des Register vides de temps en temps, pour rester connu.', no: 'R1 emballe tant qu\'on ne lui dit pas d\'arrêter. Qui le lui dit ?' },
  { a: 'R3', q: 'R3 reçoit la première image par le RP : il connaît maintenant la source. Que fait-il ?', l: ['R3', 'R1'], t: '(S,G) Join', w: 'R3 envoie un <b>Join (S,G)</b> par le plus court chemin : la fibre directe. C\'est la <b>bascule vers l\'arbre source</b> (SPT switchover), dès le premier paquet par défaut.', no: 'La bascule est décidée par le routeur des abonnés.' },
  { a: 'R3', q: 'Les images arrivent désormais par deux chemins. Qui coupe le doublon ?', l: ['R3', 'R2'], t: '(S,G) Prune, RPT-bit', w: 'R3 envoie un <b>Prune (S,G)</b> marqué « RPT-bit » vers le RP : « garde l\'arbre partagé, mais plus cette source ». Le RP n\'est plus sur le trajet des images.', no: 'Celui qui reçoit en double est le mieux placé pour couper.' },
];
W.mctree = (el, o = {}, solve = () => {}) => {
  let k = 0; el.innerHTML = `<div class="game mc-tree"><p class="pickq" aria-live="polite"></p><svg viewBox="0 0 680 260"></svg><ol class="mc-steps"></ol><div class="gfb" aria-live="polite"></div></div>`; const svg = $(el, 'svg');
  const draw = () => {
    const E2 = [['ENC', 'R1'], ['R1', 'R2'], ['R2', 'R3'], ['R1', 'R3'], ['R3', 'ECR']], fl = new Set([k >= 3 ? 'ENC-R1' : '', k >= 3 && k < 7 ? 'R1-R2' : '', k >= 3 && k < 7 ? 'R2-R3' : '', k >= 6 ? 'R1-R3' : '', k >= 3 ? 'R3-ECR' : '']), last = TS[k - 1];
    svg.innerHTML = E2.map(([a, b]) => `<line x1="${TN[a][0]}" y1="${TN[a][1]}" x2="${TN[b][0]}" y2="${TN[b][1]}" class="mc-l z" stroke-width="3"/>${fl.has(a + '-' + b) ? `<line x1="${TN[a][0]}" y1="${TN[a][1]}" x2="${TN[b][0]}" y2="${TN[b][1]}" class="mc-flow"/>` : ''}`).join('')
      + (last ? (() => { const [x1, y1] = TN[last.l[0]], [x2, y2] = TN[last.l[1]], x = (x1 + x2) / 2, y = (y1 + y2) / 2, w = last.t.length * 7.4 + 22; return `<g class="mc-pk"><rect x="${x - w / 2}" y="${y - 14}" width="${w}" height="28" rx="14"/><text x="${x}" y="${y + 4}">${x2 >= x1 ? last.t + ' →' : '← ' + last.t}</text></g>`; })() : '')
      + Object.entries(TN).map(([id, [x, y, t]]) => `<g class="mc-nd ${k < TS.length ? 'can' : ''}" data-n="${id}" ${k < TS.length ? 'tabindex="0" role="button"' : ''} aria-label="${t}">${id[0] === 'R' ? `<circle cx="${x}" cy="${y}" r="25" class="mc-bx ${id === 'R2' ? 'rp' : ''}"/>` : `<rect x="${x - 31}" y="${y - 21}" width="62" height="42" rx="9" class="mc-bx"/>`}<text x="${x}" y="${id === 'R2' ? y - 34 : y + 5}" class="mc-t">${t}</text></g>`).join('');
    $(el, '.pickq').innerHTML = k < TS.length ? `<b>${k + 1}/${TS.length}</b> ${TS[k].q} Clique l'équipement qui agit.` : 'L\'arbre définitif est en place.'; $(el, '.mc-steps').innerHTML = TS.slice(0, k).map(s => `<li><b>${s.t}</b> : ${TN[s.l[0]][2]} vers ${TN[s.l[1]][2]}</li>`).join('');
  };
  keyClick(svg, '[data-n]', g => { if (k >= TS.length) return; const s = TS[k]; if (g.dataset.n !== s.a) { fb(el, false, s.no); return; } k++; draw(); fb(el, true, s.w); if (k === TS.length) solve(); });
  draw(); fb(el, true, 'Un écran, une source, un point de rendez-vous. À toi de faire vivre l\'arbre.');
};

// ---------------------------------------------------------------- mcdr : Designated Router et querier d'un même LAN
W.mcdr = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const v = x => NS.ip2n(x.ip), dr = r.r.reduce((a, c) => c.p > a.p || (c.p === a.p && v(c) > v(a)) ? c : a), q = r.r.reduce((a, c) => v(c) < v(a) ? c : a), good = r.r.indexOf(r.ask === 'dr' ? dr : q);
  b.innerHTML = `<p class="pickq">Qui est le <b>${r.ask === 'dr' ? 'Designated Router (PIM)' : 'querier IGMP'}</b> de ce LAN ?</p><div class="mc-lan">${r.r.map((x, i) => `<button type="button" class="opt" data-j="${i}"><b>${x.n}</b><code>${x.ip}</code><span>DR priority ${x.p}</span></button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, i) => { x.disabled = true; if (i === good) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === good, r.w); });
}, solve, o.intro || 'Deux élections, deux règles différentes.');

// ---------------------------------------------------------------- mcrole : quel routeur a affiché cette table ?
const ROLE = ['Premier routeur (FHR), côté source', 'Point de rendez-vous (RP)', 'Dernier routeur (LHR), côté abonnés'];
W.mcrole = (el, o = {}, solve = () => {}) => {
  const { L } = net(o); rounds(el, o.rounds, (b, r, done) => {
    const S = E.session(L, r.r); S.mode = 'priv'; const t = (E.exec(S, 'show ip mroute ' + r.g).out || '').split('\n'), i = t.findIndex(l => /^\(/.test(l));
    b.innerHTML = `<pre class="cfgx">${esc('R?#show ip mroute ' + r.g + '\n' + t.slice(i).join('\n').trimEnd())}</pre><div class="pickopts">${ROLE.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div>`;
    b.addEventListener('click', e => { const x = e.target.closest('[data-j]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((z, j) => { z.disabled = true; if (j === r.a) z.classList.add('right'); else if (z === x) z.classList.add('wrong'); }); done(+x.dataset.j === r.a, r.w); });
  }, solve, o.intro || 'Le nom du routeur est masqué. Les flags et les interfaces suffisent à deviner son rôle.');
};

// ---------------------------------------------------------------- mcdf : élire le Designated Forwarder de chaque lien
W.mcdf = (el, o = {}, solve = () => {}) => {
  const N = { R2: [340, 50, 0], R1: [130, 200, 1], R3: [550, 200, 1] }, S = [{ a: 'R2', b: 'R1', ia: '10.0.12.2', ib: '10.0.12.1' }, { a: 'R2', b: 'R3', ia: '10.0.23.1', ib: '10.0.23.2' }, { a: 'R1', b: 'R3', ia: '10.0.13.1', ib: '10.0.13.2' }], df = s => N[s.a][2] !== N[s.b][2] ? (N[s.a][2] < N[s.b][2] ? s.a : s.b) : NS.ip2n(s.ia) > NS.ip2n(s.ib) ? s.a : s.b, got = S.map(() => null); let k = 0;
  el.innerHTML = '<div class="game mc-tree"><p class="pickq" aria-live="polite"></p><svg viewBox="0 0 680 270"></svg><div class="gfb" aria-live="polite"></div></div>'; const svg = $(el, 'svg');
  const draw = () => {
    svg.innerHTML = S.map((s, i) => { const [x1, y1] = N[s.a], [x2, y2] = N[s.b], e = (x, y, X, Y, t) => { const f = .27; return `<text x="${x + (X - x) * f}" y="${y + (Y - y) * f + (y === Y ? -10 : 0) + 4}" class="mc-s hl">${t}</text>`; }; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="mc-l ${i === k ? 'w' : got[i] ? 'g' : 'z'}" stroke-width="${i === k ? 6 : 4}"/>${e(x1, y1, x2, y2, s.ia)}${e(x2, y2, x1, y1, s.ib)}${got[i] ? `<g class="mc-pk"><rect x="${(x1 + x2) / 2 - 36}" y="${(y1 + y2) / 2 - 13}" width="72" height="26" rx="13"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 + 4}">DF : ${got[i]}</text></g>` : ''}`; }).join('')
      + Object.entries(N).map(([n, [x, y, m]]) => `<g class="mc-nd ${k < 3 ? 'can' : ''}" data-n="${n}" ${k < 3 ? 'tabindex="0" role="button"' : ''} aria-label="${n}"><circle cx="${x}" cy="${y}" r="27" class="mc-bx ${n === 'R2' ? 'rp' : ''}"/><text x="${x}" y="${y + 5}" class="mc-t">${n}</text><text x="${x + (n === 'R3' ? 0 : 0)}" y="${n === 'R2' ? y - 34 : y + 46}" class="mc-s">${n === 'R2' ? 'RP bidir · coût 0' : 'coût ' + m + ' vers le RP'}</text></g>`).join('');
    $(el, '.pickq').innerHTML = k < 3 ? `Lien <b>${S[k].a} – ${S[k].b}</b> : clique le routeur qui devient DF.` : 'Un seul DF par lien : aucune boucle possible.';
  };
  keyClick(svg, '[data-n]', g => { if (k > 2) return; const s = S[k], w = df(s), n = g.dataset.n; if (n !== s.a && n !== s.b) { fb(el, false, `${n} n'est pas sur le lien ${s.a} – ${s.b}.`); return; } if (n !== w) { fb(el, false, N[s.a][2] === N[s.b][2] ? 'Les deux sont à égale distance du RP. Le départage se fait sur l\'adresse IP de l\'interface.' : 'Le DF est le routeur le plus <b>proche du RP</b> sur ce lien.'); return; } got[k] = w; k++; draw(); if (k === 3) { fb(el, true, '<b>Trois liens, trois DF.</b> Sur la fibre R1 – R3, R3 gagne au départage (10.0.13.2 est plus haute). R1 n\'y est ni DF ni « upstream » : il n\'accepte pas le trafic bidir qui arriverait par là. C\'est ce port bloqué qui casse la boucle, comme en Spanning Tree.'); solve(); } else fb(el, true, N[s.a][2] === N[s.b][2] ? 'Égalité départagée.' : `Oui : ${w} est le plus proche du RP.`); });
  draw(); fb(el, true, 'Règle : la meilleure route vers le RP gagne (distance, puis métrique) ; à égalité, l\'adresse IP la plus haute.');
};

// ---------------------------------------------------------------- mcdiag : un incident, quatre sorties à consulter, une cause
// Chaque incident est une vraie panne injectée dans le réseau simulé : les sorties sont celles que tu verrais sur l'équipement.
W.mcdiag = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const { L } = net(r), seen = new Set(), run = (rn, c) => { const S = E.session(L, rn); S.mode = 'priv'; let t = (E.exec(S, c).out || '').split('\n'); const k = t.findIndex(l => /^\((\*|\d)/.test(l)); if (/mroute/.test(c) && k > 0) t = t.slice(k); return t.join('\n').trimEnd() || '(aucune ligne)'; };
  b.innerHTML = `<div class="mc-diag"><p class="pickq"><b>Incident.</b> ${r.p}</p><div class="mc-dc" role="group" aria-label="Commandes à consulter">${r.c.map(([rn, c], i) => `<button type="button" data-c="${i}" aria-pressed="false"><b>${rn}#</b> ${esc(c)}</button>`).join('')}</div><pre class="cfgx mc-do" aria-live="polite">Choisis une commande pour lire sa sortie.</pre><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => {
    const c = e.target.closest('[data-c]'), t = e.target.closest('[data-j]');
    if (c) { const [rn, cmd] = r.c[+c.dataset.c]; seen.add(c.dataset.c); c.classList.add('seen'); b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === c)); $(b, '.mc-do').textContent = `${rn}#${cmd}\n${run(rn, cmd)}`; return; }
    if (!t || b.dataset.lock) return; if (!seen.size) { fb(el, false, 'Pas de pari à l\'aveugle : lis au moins une sortie avant de conclure.'); return; }
    b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w);
  });
}, solve, o.intro || 'Consulte les sorties utiles, puis désigne la cause.');

// ---------------------------------------------------------------- mcassert : qui garde la parole sur le LAN ?
W.mcassert = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const v = x => NS.ip2n(x.ip), win = r.r.reduce((a, c) => c.ad < a.ad || (c.ad === a.ad && (c.met < a.met || (c.met === a.met && v(c) > v(a)))) ? c : a), good = r.r.indexOf(win);
  b.innerHTML = `<p class="pickq">Ces routeurs émettent le même flux sur le même LAN. Qui gagne l'<b>Assert</b> et continue d'émettre ?</p><div class="mc-lan">${r.r.map((x, i) => `<button type="button" class="opt" data-j="${i}"><b>${x.n}</b><code>${x.ip}</code><span>route vers la source : [${x.ad}/${x.met}]</span></button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, i) => { x.disabled = true; if (i === good) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === good, r.w); });
}, solve, o.intro || 'Entre crochets : [distance administrative / métrique], comme dans la table de routage.');

// ---------------------------------------------------------------- mcfilt : filtres de sources IGMPv3
const SRCS = ['10.20.10.50', '10.20.10.66', '10.20.40.61'];
const passes = (hs, s) => hs.some(h => h.m === 'INCLUDE' ? h.l.includes(s) : !h.l.includes(s)); // le routeur transmet ce qu'au moins un abonné accepte
W.mcfilt = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const pick = new Set();
  b.innerHTML = `<div class="mc-filt"><div class="mc-fh">${r.h.map(h => `<div><b>${h.n}</b><code>${h.m} { ${h.l.join(', ') || ' '} }</code></div>`).join('')}</div><p class="pickq">Trois sources émettent vers le groupe. Lesquelles le routeur transmet-il sur ce LAN ?</p><div class="mc-fs">${SRCS.map((s, i) => `<button type="button" class="opt" data-s="${i}" aria-pressed="false">${s}</button>`).join('')}</div><button type="button" class="btn" data-v>Vérifier</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const s = e.target.closest('[data-s]');
    if (s) { const i = +s.dataset.s; if (pick.has(i)) pick.delete(i); else pick.add(i); s.setAttribute('aria-pressed', pick.has(i)); return; }
    if (!e.target.closest('[data-v]')) return; b.dataset.lock = 1; let ok = true; b.querySelectorAll('[data-s]').forEach((x, i) => { const p = passes(r.h, SRCS[i]); x.disabled = true; if (p) x.classList.add('right'); else if (pick.has(i)) x.classList.add('wrong'); if (p !== pick.has(i)) ok = false; }); e.target.closest('[data-v]').disabled = true; done(ok, r.w);
  });
}, solve, o.intro || 'Clique les sources qui passent (aucune, une ou plusieurs), puis vérifie.');

// ---------------------------------------------------------------- mcany : l'anycast RP à l'épreuve d'une panne
W.mcany = (el, o = {}, solve = () => {}) => {
  const P = { ENC: [56, 130, 'ENC01'], R1: [170, 130, 'R1'], R2: [320, 50, 'R2'], R4: [320, 210, 'R4'], R3: [480, 130, 'R3'], ECR: [620, 130, 'ECRAN'] }, st = { msdp: false, r2: true, r4: true }, seen = [false, false, false];
  const T = ['Observe l\'écran sans MSDP', 'Active MSDP : l\'image arrive', 'Coupe R2 ou R4, avec MSDP actif, et regarde l\'écran'];
  el.innerHTML = `<div class="game mc-tree"><div class="mc-fc"><div class="mc-seg" role="group" aria-label="Actions"><button type="button" data-k="msdp">MSDP</button><button type="button" data-k="r2">R2</button><button type="button" data-k="r4">R4</button></div><span class="mc-st" aria-live="polite"></span></div><svg viewBox="0 0 680 262" role="img" aria-label="Deux RP anycast entre la source et l'écran"></svg><ol class="mc-steps"></ol><div class="gfb" aria-live="polite"></div></div>`;
  // R1 préfère R2, R3 préfère R4 : l'unicast mène chacun à son RP le plus proche encore en vie
  const near = (a, z) => st[a] ? a : st[z] ? z : null;
  const draw = first => {
    const reg = near('r2', 'r4'), join = near('r4', 'r2'), img = !!reg && !!join && (reg === join || st.msdp), up = k => st[k], via = img ? (st.r2 ? 'R2' : 'R4') : null, ln = (a, b, c, w = 3) => `<line x1="${P[a][0]}" y1="${P[a][1]}" x2="${P[b][0]}" y2="${P[b][1]}" class="${c}" stroke-width="${w}"/>`, nm = { r2: 'R2', r4: 'R4' };
    $(el, 'svg').innerHTML = [['ENC', 'R1'], ['R1', 'R2'], ['R1', 'R4'], ['R2', 'R3'], ['R4', 'R3'], ['R3', 'ECR']].map(([a, b]) => ln(a, b, 'mc-l z') + (img && (a === 'ENC' || b === 'ECR' || a === via || b === via) ? ln(a, b, 'mc-flow') : '')).join('') + (st.msdp ? ln('R2', 'R4', `mc-l ${up('r2') && up('r4') ? 'g' : 'x'}`, 4) + '<text x="332" y="134" class="mc-s hl" style="text-anchor:start">MSDP</text>' : '')
      + Object.entries(P).map(([k, [x, y, t]]) => k[0] === 'R' ? `<circle cx="${x}" cy="${y}" r="25" class="mc-bx ${k === 'R2' || k === 'R4' ? 'rp' : ''} ${(k === 'R2' && !st.r2) || (k === 'R4' && !st.r4) ? 'ko' : ''}"/><text x="${x}" y="${y + 5}" class="mc-t">${t}</text>` : `<rect x="${x - 36}" y="${y - 21}" width="72" height="42" rx="9" class="mc-bx ${k === 'ECR' ? img ? 'on' : 'ko' : ''}"/><text x="${x}" y="${y + 5}" class="mc-t">${t}</text>`).join('')
      + (reg ? `<text x="170" y="178" class="mc-s hl">Register vers ${nm[reg]}</text>` : '') + (join ? `<text x="480" y="178" class="mc-s hl">Join vers ${nm[join]}</text>` : '');
    if (!first) { if (st.msdp && img && st.r2 && st.r4) seen[1] = true; if (st.msdp && img && st.r2 !== st.r4) seen[2] = true; } if (!st.msdp && !img && st.r2 && st.r4) seen[0] = true;
    el.querySelectorAll('[data-k]').forEach(b => { const k = b.dataset.k; b.setAttribute('aria-pressed', st[k]); b.textContent = k === 'msdp' ? `MSDP ${st.msdp ? 'actif' : 'coupé'}` : `${nm[k]} ${st[k] ? 'en service' : 'en panne'}`; });
    $(el, '.mc-st').textContent = img ? 'Image à l\'écran' : 'Écran noir'; $(el, '.mc-steps').innerHTML = T.map((t, i) => `<li>${seen[i] ? '<b>Fait.</b> ' : ''}${t}</li>`).join('');
    fb(el, img, !reg ? 'Plus aucun RP en vie : ni nouvel abonné, ni nouvelle source.' : img ? reg === join ? `Un seul RP en vie : R1 et R3 se retrouvent chez <b>${nm[reg]}</b>. OSPF a suffi à déplacer tout le monde, sans changer une ligne de configuration.` : `R1 déclare la source à <b>${nm[reg]}</b>, qui prévient <b>${nm[join]}</b> par MSDP. Celui-ci rejoint la source pour son abonné.` : `La source est chez <b>${nm[reg]}</b>, l'abonné chez <b>${nm[join]}</b>. Même adresse, mais aucun échange entre eux.`);
    if (seen.every(Boolean)) solve();
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { st[b.dataset.k] = !st[b.dataset.k]; draw(); } }); draw(true);
};
})(typeof window !== 'undefined' ? window : globalThis);

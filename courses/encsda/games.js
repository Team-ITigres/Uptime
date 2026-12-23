/* Uptime — cours SD-Access : mini-jeux propres (déménagement d'un poste et registre, MTU et encapsulation, en-tête VXLAN, chemin d'un Map-Request,
   diagnostic sur de vraies sorties, lecture de sortie) et mini-terminal guidé branché sur le simulateur.
   Les verdicts sont calculés ou lus dans l'état simulé, et comparent des index, jamais des libellés affichés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.ENSD, E = G.ENGINE, LABS = G.LABS; // références gardées : le chargeur efface ENGINE et LABS ensuite
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const keyed = (root, sel, fn) => { root.addEventListener('click', e => { const t = e.target.closest(sel); if (t && root.contains(t)) fn(t); }); root.addEventListener('keydown', e => { const t = e.target.closest(sel); if ((e.key === 'Enter' || e.key === ' ') && t && t.tagName !== 'BUTTON') { e.preventDefault(); fn(t); } }); };

// Réseau prêt à l'emploi : mission de départ (panne présente, ou réseau sain avec « sane »), commandes jouées en plus
function net(o) {
  const lab = LABS.find(l => l.id === 'encsda-' + (o.lab || 8)), L = E.createLab(o.sane ? { ...lab, fault: o.fault || null } : lab); L.quiet = true;
  for (const [n, c] of Object.entries(o.run || {})) { const S = E.session(L, n); if (!S.hostSh) S.mode = 'priv'; for (const l of c.split('\n')) E.exec(S, l); }
  for (const [a, b] of o.warm || []) NS.flow(L, a, b); const old = Date.now() - 754000; for (const l of Object.values(L.st.mc)) l.forEach((m, i) => { m.t = old - i * 41000; });
  for (const r of Object.values(L.R)) r.out.length = 0; L.ev = []; L.quiet = false; return { L, lab };
}

// ---------------------------------------------------------------- sdterm : terminal guidé dans une leçon
// opts : { lab, sane?, fault?, run?, warm?, r: [équipements], try: [commandes], goals: [{ t, c(L, api, log) }], end }
W.sdterm = (el, o = {}, solve = () => {}) => {
  const { L } = net(o), names = o.r, S = {}, buf = {}, log = [], hist = []; let cur = names[0], won = false, hp = -1; const ok = o.goals.map(() => false);
  for (const n of names) { S[n] = E.session(L, n); if (!S[n].hostSh) S[n].mode = 'priv'; buf[n] = []; }
  el.innerHTML = `<div class="game sd-g sd-term"><div class="sd-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="sd-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div>
    <div class="sd-tmw">${names.length > 1 ? `<div class="sd-tmt" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="sd-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="sd-tin"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
  const scr = $(el, '.sd-scr'), inp = $(el, '.sd-tin input');
  const draw = () => { scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join(''); scr.scrollTop = scr.scrollHeight; $(el, '.sd-tin span').textContent = E.prompt(S[cur]); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur)); };
  const put = (n, t) => { for (const l of String(t).split('\n')) buf[n].push([E.classify(l), l]); if (buf[n].length > 500) buf[n].splice(0, buf[n].length - 500); };
  const check = () => { o.goals.forEach((g, i) => { if (!ok[i]) { try { ok[i] = !!g.c(L, E.api, log); } catch (e) { ok[i] = false; } } }); el.querySelectorAll('.sd-goals li').forEach((li, i) => li.classList.toggle('done', ok[i])); if (ok.every(Boolean) && !won) { won = true; fb(el, true, '<b>Bien joué.</b> ' + (o.end || '')); solve(); } };
  const run = l => { buf[cur].push(['sd-c', E.prompt(S[cur]) + l]); const r = E.exec(S[cur], l) || {}; if (r.clear) buf[cur] = []; if (r.out) put(cur, r.out); log.push({ r: cur, cmd: l.trim(), out: r.out || '' }); for (const n of names) { const x = L.R[n].out.splice(0); if (x.length) put(n, x.join('\n')); } draw(); check(); };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; if (v.trim()) { hist.push(v); hp = -1; } run(v); }
    else if (e.key === 'Tab' && inp.value) { e.preventDefault(); const c = E.complete(S[cur], inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && !S[cur].hostSh) { e.preventDefault(); buf[cur].push(['sd-c', E.prompt(S[cur]) + inp.value + '?']); put(cur, E.help(S[cur], inp.value)); draw(); }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; } else if (e.key !== 'Shift') e.stopPropagation();
  });
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]'); if (t) { cur = t.dataset.t; draw(); inp.focus({ preventScroll: true }); } else if (c) { inp.value = o.try[+c.dataset.c]; inp.focus({ preventScroll: true }); } });
  draw(); check(); fb(el, true, o.intro || 'Tape les commandes, ou clique une suggestion puis Entrée. « ? » affiche l\'aide.');
};
NS.saw = (cmd, re, r) => (L, A, log) => log.some(x => cmd.test(x.cmd) && (!r || x.r === r) && (!re || re.test(x.out)));

// ---------------------------------------------------------------- sdread : trouver l'information dans une vraie sortie
W.sdread = (el, o = {}, solve = () => {}) => {
  const { L } = net(o), S = E.session(L, o.r); if (!S.hostSh) S.mode = 'priv'; const t = (E.exec(S, o.cmd).out || '').split('\n'); while (t.length && !t[t.length - 1].trim()) t.pop(); const head = `${L.R[o.r].host}#${o.cmd}`;
  rounds(el, o.rounds, (b, r, done) => {
    b.innerHTML = `<p class="pickq">${r.q}</p><div class="sd-g"><div class="sd-rd"><div class="sd-c">${esc(head)}</div>${t.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<div>&nbsp;</div>').join('')}</div></div>`;
    b.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; const good = r.re.test(t[+x.dataset.i]); b.querySelectorAll('[data-i]').forEach(z => { z.disabled = true; if (r.re.test(t[+z.dataset.i])) z.classList.add('right'); }); if (!good) x.classList.add('wrong'); done(good, r.w); });
  }, solve, o.intro || 'Clique la ligne qui répond à la question.');
};

// ---------------------------------------------------------------- sddiag : un incident réel injecté, des sorties à consulter, une cause
W.sddiag = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const { L } = net({ lab: 8, sane: true, ...r }), seen = new Set(), run = (n, c) => { const S = E.session(L, n); if (!S.hostSh) S.mode = 'priv'; return (E.exec(S, c).out || '').trimEnd() || '(aucune ligne)'; };
  b.innerHTML = `<div class="sd-g"><p class="pickq"><b>Incident.</b> ${r.p}</p><div class="sd-ev" role="group" aria-label="Commandes à consulter">${r.c.map(([n, c], i) => `<button type="button" data-c="${i}" aria-pressed="false"><b>${n}</b> ${esc(c)}</button>`).join('')}</div><pre class="cfgx sd-do" tabindex="0" aria-live="polite">Choisis une commande pour lire sa sortie.</pre><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => {
    const c = e.target.closest('[data-c]'), t = e.target.closest('[data-j]'); if (c) { const [n, cmd] = r.c[+c.dataset.c]; seen.add(c.dataset.c); b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === c)); $(b, '.sd-do').textContent = `${n}${L.R[n].kind === 'host' ? '$ ' : '#'}${cmd}\n${run(n, cmd)}`; return; }
    if (!t || b.dataset.lock) return; if (!seen.size) { fb(el, false, 'Pas de pari à l\'aveugle : lis au moins une sortie avant de conclure.'); return; }
    b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w);
  });
}, solve, o.intro || 'Consulte les sorties utiles, puis désigne la cause.');

// ---------------------------------------------------------------- sdmove : le poste déménage, le registre suit
W.sdmove = (el, o = {}, solve = () => {}) => {
  const ED = [['EN-01', '10.255.1.21', 130], ['EN-02', '10.255.1.22', 370], ['EN-03', '10.255.1.23', 610]]; let at = 0, reg = 0, cache = 0, step = 'idle', won = false; const been = new Set([0]);
  el.innerHTML = '<div class="game sd-g"><svg class="sd-sc" viewBox="0 0 740 290" role="group" aria-label="Trois edge nodes et un poste"></svg><div class="sd-gl"><button type="button" class="btn" data-n></button><p class="sd-stt" aria-live="polite"></p></div><div class="sd-bk"></div><div class="gfb" aria-live="polite"></div></div>';
  const T = { idle: 'Clique un autre edge node pour y déplacer Léa.', moved: 'Léa est rebranchée. Son IP n\'a pas changé, mais le registre indique encore l\'ancien edge.', reg: 'Le nouvel edge a envoyé un Map-Register : le registre est à jour. L\'ancien edge reçoit un Map-Notify.' };
  const draw = () => {
    const x = ED[at][2]; $(el, 'svg').innerHTML = `<line x1="370" y1="54" x2="130" y2="150" class="c"/><line x1="370" y1="54" x2="370" y2="150" class="c"/><line x1="370" y1="54" x2="610" y2="150" class="c"/><rect x="300" y="24" width="140" height="50" rx="10" class="bx cp"/><text x="370" y="46">CP-01</text><text x="370" y="64" class="s">le registre</text>${ED.map(([n, r, X], i) => `<g class="${step !== 'moved' && i !== at ? 'can' : ''}" ${step !== 'moved' && i !== at ? `data-e="${i}" tabindex="0" role="button" aria-label="Déplacer Léa vers ${n}"` : ''}><rect x="${X - 66}" y="136" width="132" height="50" rx="10" class="bx ${i === at ? 'on' : ''}"/><text x="${X}" y="158">${n}</text><text x="${X}" y="176" class="s">${r}</text></g>`).join('')}<line x1="${x}" y1="188" x2="${x}" y2="226"/><rect x="${x - 60}" y="226" width="120" height="44" rx="22" class="bx on"/><text x="${x}" y="245">Léa</text><text x="${x}" y="262" class="s">10.40.21.51</text>`;
    $(el, '.sd-stt').textContent = T[step]; const b = $(el, '[data-n]'); b.hidden = step === 'idle'; b.textContent = step === 'moved' ? 'Envoyer le Map-Register' : 'Mettre à jour le cache d\'EN-02';
    $(el, '.sd-bk').innerHTML = `<table><caption>Registre de CP-01 (instance 4099)</caption><tr><th>EID</th><th>RLOC</th></tr><tr class="${step === 'reg' ? 'new' : ''}"><td><code>10.40.21.51/32</code></td><td><code>${ED[reg][1]}</code></td></tr><tr><td><code>10.40.21.62/32</code></td><td><code>10.255.1.22</code></td></tr></table><table><caption>Map-cache d'un correspondant</caption><tr><th>EID</th><th>RLOC</th></tr><tr class="${cache !== at ? '' : step === 'idle' && been.size > 1 ? 'new' : ''}"><td><code>10.40.21.51/32</code></td><td><code>${ED[cache][1]}</code>${cache !== at ? ' (périmé)' : ''}</td></tr></table>`;
  };
  keyed(el, '[data-e]', t => { at = +t.dataset.e; been.add(at); step = 'moved'; draw(); fb(el, true, 'Même adresse IP, même passerelle, même masque. <b>Seul le lieu a changé.</b> Que faut-il mettre à jour ?'); });
  $(el, '[data-n]').addEventListener('click', () => { if (step === 'moved') { reg = at; step = 'reg'; fb(el, true, 'Reste un piège : un correspondant garde l\'ancienne réponse en cache. Si un paquet arrive à l\'ancien edge, celui-ci lui envoie un <b>SMR</b> (Solicit-Map-Request) : « ta fiche est périmée, redemande ».'); } else { cache = at; step = 'idle'; if (been.size > 2 && !won) { won = true; fb(el, true, '<b>Voilà l\'idée de LISP.</b> L\'identité (EID) ne bouge jamais, le lieu (RLOC) change, et un seul registre fait foi. Aucun VLAN étiré d\'un bout à l\'autre du campus.'); solve(); } else fb(el, true, 'Le correspondant a redemandé et reçu le nouveau RLOC. Déplace encore Léa, vers l\'edge qu\'elle n\'a pas visité.'); } draw(); });
  draw(); fb(el, true, 'Fais visiter les trois edge nodes à Léa, et observe ce qui change dans chaque table.');
};

// ---------------------------------------------------------------- sdmtu : la place que prend l'encapsulation
W.sdmtu = (el, o = {}, solve = () => {}) => {
  let mtu = 1500, sz = 1500, won = false; const saw = { ko: false, ok: false };
  el.innerHTML = `<div class="game sd-g"><div class="sd-gl"><label>Paquet IP du poste <b data-s></b><input type="range" data-z min="100" max="1500" step="50" value="1500" aria-label="Taille du paquet IP"></label><label>MTU de l'underlay <b data-m></b><input type="range" data-u min="1500" max="9100" step="10" value="1500" aria-label="MTU de l'underlay"></label></div><div class="sd-bar"></div><div class="sd-lim" role="img"></div><p class="sd-stt" aria-live="polite"></p><div class="gfb" aria-live="polite"></div></div>`;
  const draw = first => {
    const t = sz + 50, ok = t <= mtu; if (sz === 1500) saw[ok ? 'ok' : 'ko'] = true; $(el, '[data-s]').textContent = sz + ' octets'; $(el, '[data-m]').textContent = mtu + ' octets';
    $(el, '.sd-bar').innerHTML = `<div class="o" style="flex:2">IP externe<br>20</div><div class="o" style="flex:1">UDP<br>8</div><div class="v" style="flex:1.4">VXLAN<br>8</div><div class="v" style="flex:1.8">Ethernet<br>14</div><div style="flex:${2 + sz / 180}">Paquet IP du poste<br>${sz}</div>`;
    const m = Math.max(mtu, t) * 1.02, l = $(el, '.sd-lim'); l.innerHTML = `<i class="${ok ? '' : 'ko'}" style="width:${100 * t / m}%"></i><u style="left:${100 * mtu / m}%"></u>`; l.setAttribute('aria-label', `${t} octets pour un MTU de ${mtu}`);
    $(el, '.sd-stt').innerHTML = ok ? `<b>${t} octets</b> à transporter, MTU ${mtu} : le paquet passe.` : `<b>${t} octets</b> à transporter, MTU ${mtu} : le paquet est jeté. Le poste n'en sait rien.`;
    if (saw.ko && saw.ok && !won) { won = true; fb(el, true, '<b>1550 octets</b> suffisent tout juste pour un paquet de 1500. Aurora met <b>9100</b> partout, la valeur que pose LAN Automation : on ne recalcule jamais.'); solve(); } else if (!first && !won) fb(el, true, sz < 1500 ? 'Un petit paquet passe même avec 1500. C\'est pour cela que le ping ment. Remonte la taille à 1500, puis cherche le MTU qui convient.' : 'Augmente le MTU jusqu\'à ce que le paquet de 1500 octets passe.');
  };
  el.addEventListener('input', e => { if (e.target.matches('[data-z]')) sz = +e.target.value; else if (e.target.matches('[data-u]')) mtu = +e.target.value; draw(); });
  draw(true); fb(el, true, 'Réduis d\'abord le paquet, comme un ping. Puis remets 1500 et cherche le plus petit MTU qui le laisse passer.');
};

// ---------------------------------------------------------------- sdhdr : quel champ répond à la question ?
const HDR = [['o', 'Ethernet externe', 'MAC du prochain saut'], ['o', 'IP externe', '10.255.1.21 vers 10.255.1.22'], ['o', 'UDP', 'destination 4789'], ['vx', 'Group Policy ID', '10'], ['vx', 'VNI', '4099'], ['in', 'IP d\'origine', '10.40.21.51 vers 10.40.21.62']];
W.sdhdr = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || [
  { q: 'Un routeur de l\'underlay doit choisir le prochain saut. Que lit-il ?', a: 1, w: 'L\'<b>IP externe</b>, de RLOC à RLOC. Il ne regarde jamais plus loin : c\'est pourquoi un intermediate node n\'a besoin ni de LISP, ni de VRF.' },
  { q: 'L\'edge de sortie doit savoir dans quelle VRF déposer le paquet. Que lit-il ?', a: 4, w: 'Le <b>VNI</b>, égal à l\'instance LISP. 4099 désigne CORP_VN sur tous les nœuds.' },
  { q: 'L\'edge de sortie doit savoir si Léa a le droit de joindre cette destination. Que lit-il ?', a: 3, w: 'Le <b>Group Policy ID</b> porte le SGT de l\'émetteur : 10, Collaborateurs. Avec le groupe de la destination, il trouve la case de la matrice.' },
  { q: 'L\'underlay doit répartir plusieurs flux entre les mêmes RLOC sur deux chemins. Quel en-tête rend ces flux différents ?', a: 2, w: 'L\'<b>UDP</b> : son port source est calculé à partir du paquet d\'origine. Les deux adresses IP externes, elles, sont identiques pour tous les flux.' },
], (b, r, done) => {
  b.innerHTML = `<div class="sd-g"><p class="pickq">${r.q}</p><div class="sd-hd">${HDR.map(([c, t, v], i) => `<button type="button" class="${c}" data-i="${i}">${t}<small>${v}</small></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-i]').forEach((x, i) => { x.disabled = true; if (i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.i === r.a, r.w); });
}, solve, o.intro || 'Clique le champ utile.');

// ---------------------------------------------------------------- sdpath : à toi de porter le paquet, étape par étape
W.sdpath = (el, o = {}, solve = () => {}) => {
  const N = { pc: [70, 210, 'Léa', '10.40.21.51', ''], e1: [220, 210, 'EN-01', '10.255.1.21', 'on'], cp: [370, 50, 'CP-01', '10.255.1.1', 'cp'], bn: [560, 50, 'BN-01', '10.255.1.11', 'bn'], e2: [520, 210, 'EN-02', '10.255.1.22', 'on'], th: [670, 210, 'Thomas', '10.40.21.62', ''] };
  const S = [
    ['pc', 'e1', 'Léa envoie un paquet à Thomas. Quel équipement le reçoit en premier ?', 'EN-01 porte la <b>passerelle anycast</b>. Son map-cache ne contient rien pour 10.40.21.62.'],
    ['e1', 'cp', 'EN-01 ne sait pas où est Thomas. À qui envoie-t-il un Map-Request ?', 'Au <b>control plane node</b>, le seul à tenir le registre.'],
    ['cp', 'e1', 'CP-01 connaît la réponse. À qui l\'envoie-t-il ?', 'À <b>celui qui a demandé</b>. Le Map-Reply dit : « derrière 10.255.1.22 ». Le paquet de Léa, lui, n\'est jamais passé par CP-01.'],
    ['e1', 'e2', 'EN-01 a le RLOC en cache. Vers qui encapsule-t-il ?', 'Directement vers <b>EN-02</b>, en VXLAN. Aucun détour par un point central : c\'est le plan de données.'],
    ['e2', 'th', 'EN-02 retire VXLAN et contrôle le SGT. À qui remet-il le paquet ?', 'À <b>Thomas</b>, qui n\'a rien vu de tout cela.']]; let i = 0, miss = 0;
  el.innerHTML = '<div class="game sd-g"><p class="pickq" aria-live="polite"></p><svg class="sd-sc" viewBox="0 0 740 260" role="group" aria-label="Trajet du paquet"></svg><div class="gfb" aria-live="polite"></div></div>';
  const line = (a, b, c) => `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}" class="${c}"/>`;
  const draw = () => { const s = S[i], at = s ? s[0] : 'th'; $(el, '.pickq').innerHTML = s ? `<b>Étape ${i + 1} sur ${S.length}.</b> ${s[2]}` : '<b>Paquet livré.</b>'; $(el, 'svg').innerHTML = line('pc', 'e1', '') + line('e2', 'th', '') + line('e1', 'cp', i === 1 || i === 2 ? 'c' : '') + line('e1', 'e2', i > 3 ? 'v' : '') + Object.entries(N).map(([k, [x, y, t, ip, c]]) => `<g class="${s && k !== at ? 'can' : ''}" ${s && k !== at ? `data-k="${k}" tabindex="0" role="button" aria-label="${t}"` : ''}><rect x="${x - 58}" y="${y - 25}" width="116" height="50" rx="${c ? 10 : 25}" class="bx ${c}"/><text x="${x}" y="${y - 2}">${t}</text><text x="${x}" y="${y + 15}" class="s">${ip}</text></g>`).join('') + `<circle cx="${N[at][0] + 44}" cy="${N[at][1] - 26}" r="9" style="fill:var(--sd-vx)"/>`; };
  keyed(el, '[data-k]', t => { const s = S[i]; if (!s) return; if (t.dataset.k === s[1]) { fb(el, true, s[3]); i++; draw(); if (i === S.length) { fb(el, true, `${s[3]} ${miss ? `Tu as hésité ${miss} fois : rejoue mentalement le trajet.` : 'Sans une erreur.'} Les paquets suivants sauteront les étapes 2 et 3 : la réponse est en cache pour 24 heures.`); solve(); } } else { miss++; fb(el, false, { bn: 'Le border node sert à <b>sortir</b> de la fabric. Thomas est à l\'intérieur.', cp: 'Le control plane node répond à des questions, il ne transporte pas le trafic.', th: 'Pas encore : personne ne sait où est Thomas, ou le paquet n\'est pas sur le bon edge.', e2: 'EN-01 ne connaît pas encore ce chemin, ou ce n\'est pas à lui de parler maintenant.', e1: 'Ce n\'est pas le bon sens : relis la question.', pc: 'Le paquet s\'éloigne de Léa, il ne revient pas.' }[t.dataset.k]); } });
  draw(); fb(el, true, 'Le point violet marque l\'endroit où se trouve le message. Clique sa prochaine destination.');
};
})(typeof window !== 'undefined' ? window : globalThis);

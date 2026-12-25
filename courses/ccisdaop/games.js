/* Uptime — cours SD-Access, niveau CCIE (exploitation) : mini-jeux propres, branchés sur le simulateur.
   soterm : terminal guidé               soread : trouver l'information dans une vraie sortie   sodiag : incident injecté, sorties à consulter, cause à nommer
   sotpl  : ce qui passe un port, avant  soprio : régler l'aller et le retour séparément        sotag  : faire traverser un SGT par le SD-WAN
   somtx  : remplir la matrice, réponse comprise                                                sodoc  : dossier de conception (module Design)
   Les verdicts viennent de l'état simulé ou comparent des index, jamais des libellés affichés. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.CSO, E = G.ENGINE; // références gardées : le chargeur efface ENGINE ensuite
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s), dv = (...n) => Object.fromEntries(n.map(x => [x, {}]));
// Réseaux sains prêts à l'emploi ; une leçon peut y ajouter un défaut (fault) ou des commandes déjà tapées (run)
const SIEGE = ['CP-01', 'BN-01', 'BN-02', 'IN-01', 'EN-01', 'EN-02', 'EN-03', 'FUS-01'];
const NETS = {
  siege: { routers: dv(...SIEGE), hosts: ['PC-LEA', 'PC-THOMAS', 'PC-HUGO', 'NVR-01', 'GTB-01', 'CAM-07', 'IMP-02'], pools: [2047] },
  hall: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'EN-02', 'EN-04', 'FUS-01'), hosts: ['PC-LEA', 'PC-NEUF', 'PC-BILLET', 'SCAN-04', 'IMP-04', 'IMP-02', 'CAM-04', 'NVR-01'], pools: [1024, 2047] },
  exit: { routers: dv(...SIEGE), hosts: ['PC-LEA', 'PC-THOMAS', 'NVR-01'], traf: [{ src: 'PC-LEA', dst: 'SRV-WEB01', up: 100, down: 400 }] },
  l2: { routers: dv('CP-01', 'BN-01', 'IN-01', 'BN-03', 'SW-ANC', 'EN-01', 'EN-02', 'FUS-01'), hosts: ['PC-LEA', 'PC-THOMAS', 'PC-ARCH', 'SRV-ARCH'], l2h: true },
  multi: { routers: dv('CP-01', 'BN-01', 'BN-02', 'IN-01', 'EN-01', 'MET-01', 'TC-01', 'BN-S1', 'EN-S1', 'FUS-01'), hosts: ['PC-LEA', 'NVR-01', 'INV-01', 'PC-STADE', 'CAM-S1', 'INV-S1'], transit: ['siege', 'stade'], pools: [1031], anchor: ['stade'] },
  wan: { routers: dv('CP-01', 'BN-01', 'IN-01', 'EN-01', 'WE-01', 'WE-02', 'BN-E1', 'EN-E1'), hosts: ['PC-LEA', 'NVR-01', 'CAM-07', 'PC-ENT', 'CAM-E1'], hostOpt: { 'CAM-07': { at: 'EN-01' } }, wan: {} },
};
function net(o) {
  const base = NETS[o.net || 'siege'], L = E.createLab({ id: 'jeu', ...base, ...(o.hosts ? { routers: { ...base.routers, ...Object.fromEntries(o.hosts.map(h => [h, { kind: 'host' }])) } } : {}), fault: o.fault || null });
  L.quiet = true; for (const [n, c] of Object.entries(o.run || {})) { const S = E.session(L, n); if (!S.hostSh) S.mode = 'priv'; for (const l of c.split('\n')) E.exec(S, l); } for (const r of Object.values(L.R)) r.out.length = 0; L.ev = []; L.quiet = false; return L;
}

// ---------------------------------------------------------------- soterm : terminal guidé dans une leçon
// opts : { net, fault?, run?, hosts?, r: [équipements], try: [commandes], goals: [{ t, c(L, api, log) }], end }
W.soterm = (el, o = {}, solve = () => {}) => {
  const L = net(o), names = o.r, S = {}, buf = {}, log = [], hist = []; let cur = names[0], won = false, hp = -1; const ok = o.goals.map(() => false);
  for (const n of names) { S[n] = E.session(L, n); if (!S[n].hostSh) S[n].mode = 'priv'; buf[n] = []; }
  el.innerHTML = `<div class="game so-g so-term"><div class="so-goals"><h5>À faire</h5><ol>${o.goals.map(g => `<li>${g.t}</li>`).join('')}</ol>${o.try ? `<h5>Commandes utiles</h5><div class="so-try">${o.try.map((c, i) => `<button type="button" data-c="${i}">${esc(c)}</button>`).join('')}</div>` : ''}</div>
    <div class="so-tmw">${names.length > 1 ? `<div class="so-tmt" role="tablist">${names.map(n => `<button type="button" role="tab" data-t="${n}">${n}</button>`).join('')}</div>` : ''}<div class="so-scr" role="log" tabindex="0" aria-label="Sortie du terminal"></div><label class="so-tin"><span></span><input autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Commande"></label></div><div class="gfb" aria-live="polite"></div></div>`;
  const scr = $(el, '.so-scr'), inp = $(el, '.so-tin input');
  const draw = () => { scr.innerHTML = buf[cur].map(([c, t]) => `<div class="${c || ''}">${esc(t) || '&nbsp;'}</div>`).join(''); scr.scrollTop = scr.scrollHeight; $(el, '.so-tin span').textContent = E.prompt(S[cur]); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === cur)); };
  const put = (n, t) => { for (const l of String(t).split('\n')) buf[n].push([E.classify(l), l]); if (buf[n].length > 500) buf[n].splice(0, buf[n].length - 500); };
  const verify = () => { o.goals.forEach((g, i) => { if (!ok[i]) { try { ok[i] = !!g.c(L, E.api, log); } catch (e) { ok[i] = false; } } }); el.querySelectorAll('.so-goals li').forEach((li, i) => li.classList.toggle('done', ok[i])); if (ok.every(Boolean) && !won) { won = true; fb(el, true, '<b>Bien joué.</b> ' + (o.end || '')); solve(); } };
  const run = l => { buf[cur].push(['so-c', E.prompt(S[cur]) + l]); const r = E.exec(S[cur], l) || {}; if (r.clear) buf[cur] = []; if (r.out) put(cur, r.out); log.push({ r: cur, cmd: l.trim(), out: r.out || '' }); for (const n of names) { const x = L.R[n].out.splice(0); if (x.length) put(n, x.join('\n')); } draw(); verify(); };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; if (v.trim()) { hist.push(v); hp = -1; } run(v); }
    else if (e.key === 'Tab' && inp.value) { e.preventDefault(); const c = E.complete(S[cur], inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && !S[cur].hostSh) { e.preventDefault(); buf[cur].push(['so-c', E.prompt(S[cur]) + inp.value + '?']); put(cur, E.help(S[cur], inp.value)); draw(); }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = hp < 0 ? hist.length - 1 : Math.max(0, hp - 1); inp.value = hist[hp]; } else if (e.key !== 'Shift') e.stopPropagation();
  });
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'), c = e.target.closest('[data-c]'); if (t) { cur = t.dataset.t; draw(); inp.focus({ preventScroll: true }); } else if (c) { inp.value = o.try[+c.dataset.c]; inp.focus({ preventScroll: true }); } });
  draw(); verify(); fb(el, true, o.intro || 'Tape les commandes, ou clique une suggestion puis Entrée. « ? » affiche l\'aide.');
};
NS.saw = (cmd, re, r) => (L, A, log) => log.some(x => cmd.test(x.cmd) && (!r || x.r === r) && (!re || re.test(x.out)));

// ---------------------------------------------------------------- soread : cliquer la ligne qui répond
W.soread = (el, o = {}, solve = () => {}) => {
  const L = net(o), S = E.session(L, o.r); if (!S.hostSh) S.mode = 'priv'; const t = (E.exec(S, o.cmd).out || '').split('\n').slice(o.from || 0); while (t.length && !t[t.length - 1].trim()) t.pop(); const head = `${L.R[o.r].host}#${o.cmd}`;
  rounds(el, o.rounds, (b, r, done) => {
    b.innerHTML = `<p class="pickq">${r.q}</p><div class="so-g"><div class="so-rd"><div class="so-c">${esc(head)}</div>${t.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<div>&nbsp;</div>').join('')}</div></div>`;
    b.addEventListener('click', e => { const x = e.target.closest('[data-i]'); if (!x || b.dataset.lock) return; b.dataset.lock = 1; const good = r.re.test(t[+x.dataset.i]); b.querySelectorAll('[data-i]').forEach(z => { z.disabled = true; if (r.re.test(t[+z.dataset.i])) z.classList.add('right'); }); if (!good) x.classList.add('wrong'); done(good, r.w); });
  }, solve, o.intro || 'Clique la ligne qui répond à la question.');
};

// ---------------------------------------------------------------- sodiag : consulter, puis conclure
W.sodiag = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = net({ net: o.net, ...r }), seen = new Set(), run = (n, c) => { const S = E.session(L, n); if (!S.hostSh) S.mode = 'priv'; return (E.exec(S, c).out || '').trimEnd() || '(aucune ligne)'; };
  b.innerHTML = `<div class="so-g"><p class="pickq"><b>Incident.</b> ${r.p}</p><div class="so-ev" role="group" aria-label="Commandes à consulter">${r.c.map(([n, c], i) => `<button type="button" data-c="${i}" aria-pressed="false"><b>${n}</b> ${esc(c)}</button>`).join('')}</div><pre class="cfgx so-do" tabindex="0" aria-live="polite">Choisis une commande pour lire sa sortie.</pre><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => {
    const c = e.target.closest('[data-c]'), t = e.target.closest('[data-j]'); if (c) { const [n, cmd] = r.c[+c.dataset.c]; seen.add(c.dataset.c); b.querySelectorAll('[data-c]').forEach(x => x.setAttribute('aria-pressed', x === c)); $(b, '.so-do').textContent = `${n}${L.R[n].kind === 'host' ? '$ ' : '#'}${cmd}\n${run(n, cmd)}`; return; }
    if (!t || b.dataset.lock) return; if (seen.size < 2) { fb(el, false, 'Pas de pari : recoupe au moins <b>deux</b> sorties avant de conclure.'); return; }
    b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w);
  });
}, solve, o.intro || 'Recoupe au moins deux sorties, puis désigne la cause.');

// ---------------------------------------------------------------- sotpl : ce qui passe un port, modèle par modèle
W.sotpl = (el, o = {}, solve = () => {}) => {
  const T = ['EAPOL (802.1X)', 'DHCP', 'DNS', 'HTTPS'];
  const R = [ // [modèle, situation, ce qui passe, explication]
    ['Closed Authentication', 'Le poste vient d\'être branché. Rien n\'est décidé.', [1, 0, 0, 0], 'Fermé, c\'est fermé : seules les trames de l\'authentification entrent. DHCP attend, et c\'est là que certains équipements renoncent.'],
    ['Low Impact', 'Même moment, même poste.', [1, 1, 1, 0], 'Le filtre <code>IPV4_PRE_AUTH_ACL</code> laisse DHCP et DNS. L\'équipement a déjà son adresse quand la décision tombe.'],
    ['Open Authentication', 'L\'authentification vient d\'<b>échouer</b>.', [1, 1, 1, 1], 'Open n\'empêche rien : il <b>observe</b>. Le commutateur note « Unauthorized », et le trafic passe quand même, sans étiquette.'],
    ['Low Impact', 'ISE a dit oui, mais <b>sans dACL</b> dans sa réponse.', [1, 1, 1, 0], 'Le port est « Authorized », et l\'ACL du port n\'a pas bougé. En Low Impact, c\'est la dACL qui la remplace. L\'oublier dans ISE donne un oui qui ne sert à rien.'],
    ['Closed Authentication', 'ISE a dit oui.', [1, 1, 1, 1], 'Pas de filtre sur le port : l\'autorisation suffit. Le VLAN et le SGT arrivent avec elle.'],
  ];
  rounds(el, R, (b, r, done) => {
    const on = [0, 0, 0, 0]; b.innerHTML = `<div class="so-g"><p class="pickq"><b>${r[0]}.</b> ${r[1]} Coche ce qui <b>entre</b> dans le réseau.</p><div class="so-gate" role="group" aria-label="Trafics">${T.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="false"><span>${x}</span><small>bloqué</small></button>`).join('')}</div><button type="button" class="btn" data-v>Vérifier</button></div>`;
    b.addEventListener('click', e => { if (b.dataset.lock) return; const t = e.target.closest('[data-i]'); if (t) { const i = +t.dataset.i; on[i] ^= 1; t.setAttribute('aria-pressed', !!on[i]); $(t, 'small').textContent = on[i] ? 'passe' : 'bloqué'; return; } if (!e.target.closest('[data-v]')) return; b.dataset.lock = 1; b.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.querySelectorAll('[data-i]').forEach((x, i) => { if (on[i] !== r[2][i]) x.classList.add('bad'); $(x, 'small').textContent = r[2][i] ? 'passe' : 'bloqué'; x.setAttribute('aria-pressed', !!r[2][i]); }); done(on.every((v, i) => v === r[2][i]), r[3]); });
  }, solve, 'Cinq situations. Un même port, trois façons de le garder.');
};

// ---------------------------------------------------------------- soprio : l'aller et le retour se règlent séparément
W.soprio = (el, o = {}, solve = () => {}) => {
  const L = net({ net: 'exit' }), V = { p1: 10, p2: 10, a1: 0, a2: 0 }; let g = 0;
  const GOAL = [['Fais sortir tout le trafic par <b>BN-01</b>. Ne touche pas au retour.', s => s.ex === 'BN-01' && V.a1 + V.a2 === 0, 'Une priorité plus <b>basse</b>, et l\'edge node n\'a plus qu\'une sortie. Le retour n\'a pas bougé : FUS-01 ne lit pas LISP.'], ['Envoie maintenant <b>tout</b> par <b>BN-02</b>, aller et retour.', s => s.ex === 'BN-02' && s.rt === 'BN-02', 'Deux réglages, deux publics : la priorité parle aux edge nodes, l\'AS path parle au routeur de fusion.'], ['Reviens à un aller <b>partagé</b>, avec un retour par BN-01 <b>écrit</b>, et pas seulement dû au hasard des identifiants.', s => s.ex === 'BN-01, BN-02' && s.rt === 'BN-01' && V.a2 > V.a1, 'À priorités égales, les flux se répartissent. L\'AS path allongé sur BN-02 garde le retour chez BN-01, quels que soient l\'âge des routes et les identifiants.']];
  el.innerHTML = '<div class="game so-g"><p class="pickq" aria-live="polite"></p><div class="so-gl"></div><svg class="so-sc" viewBox="0 0 740 250" role="img"></svg><p class="so-stt" aria-live="polite"></p><div class="gfb" aria-live="polite"></div></div>';
  $(el, '.so-gl').innerHTML = [['p1', 'Border Priority de BN-01', 1, 10], ['p2', 'Border Priority de BN-02', 1, 10], ['a1', 'AS prepend de BN-01', 0, 3], ['a2', 'AS prepend de BN-02', 0, 3]].map(([k, t, a, b]) => `<label>${t} <b data-n="${k}"></b><input type="range" min="${a}" max="${b}" value="${V[k]}" data-k="${k}" aria-label="${t}"></label>`).join('');
  const draw = () => {
    const X = NS.whatIf(L, C => { C.R['BN-01'].lisp.dpri = V.p1; C.R['BN-02'].lisp.dpri = V.p2; for (const [n, k] of [['BN-01', 'a1'], ['BN-02', 'a2']]) { C.R[n].rmaps.P = { prep: V[k] }; for (const A of Object.values(C.R[n].bgp.af)) for (const z of Object.values(A.nbr)) z.out = 'P'; } }), A = E.api, ex = A.exits(X, 'PC-LEA'), rt = A.back(X, 'CORP_VN', 'siege'), s = { ex: ex.join(', '), rt };
    const N = { e: [120, 125], b1: [370, 58], b2: [370, 192], f: [620, 125] }, ln = (a, b, k, d) => `<line x1="${N[a][0]}" y1="${N[a][1] + d}" x2="${N[b][0]}" y2="${N[b][1] + d}" class="${k}"/>`, bx = (k, t, u, c) => `<rect x="${N[k][0] - 62}" y="${N[k][1] - 24}" width="124" height="48" rx="10" class="bx ${c}"/><text x="${N[k][0]}" y="${N[k][1] - 2}">${t}</text><text x="${N[k][0]}" y="${N[k][1] + 15}" class="s">${u}</text>`, out = n => ex.includes(n), back = n => rt === n;
    $(el, 'svg').innerHTML = [['b1', 'BN-01'], ['b2', 'BN-02']].map(([k, n]) => ln('e', k, out(n) ? 'v' : '', -6) + ln(k, 'f', out(n) ? 'v' : '', -6) + (back(n) ? ln('e', k, 'c', 8) + ln(k, 'f', 'c', 8) : '')).join('') + bx('e', 'EN-01', 'Léa', 'on') + bx('b1', 'BN-01', `priorité ${V.p1}`, 'bn') + bx('b2', 'BN-02', `priorité ${V.p2}`, 'bn') + bx('f', 'FUS-01', 'vers les serveurs', ''); $(el, 'svg').setAttribute('aria-label', `Aller par ${s.ex}, retour par ${rt}`);
    for (const k of Object.keys(V)) $(el, `[data-n="${k}"]`).textContent = V[k]; $(el, '.so-stt').innerHTML = `Aller (trait plein) : <b>${s.ex}</b>. Retour (pointillés) : <b>${rt}</b>. AS path vus par FUS-01 : ${['a1', 'a2'].map((k, i) => `BN-0${i + 1} <code>${Array(V[k] + 1).fill(65010).join(' ')}</code>`).join(', ')}.`;
    if (GOAL[g] && GOAL[g][1](s)) { fb(el, true, GOAL[g][2]); g++; if (g === GOAL.length) solve(); } $(el, '.pickq').innerHTML = GOAL[g] ? `<b>Étape ${g + 1} sur 3.</b> ${GOAL[g][0]}` : '<b>Terminé.</b> Quatre curseurs, deux décideurs.';
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { V[k] = +e.target.value; draw(); } }); draw(); fb(el, true, 'Déplace les curseurs. Le schéma est calculé par le simulateur, comme dans les missions.');
};

// ---------------------------------------------------------------- sotag : un SGT à travers le SD-WAN, maillon par maillon
W.sotag = (el, o = {}, solve = () => {}) => {
  const L = net({ net: 'wan' }), S = { b1: false, w1: false, p: false, w2: false, b2: false }, seen = new Set(); let won = false;
  const M = [['b1', 'BN-01, trunk', 'cts manual'], ['w1', 'WE-01, côté LAN', 'cts manual'], ['p', 'Tunnel SD-WAN', 'CTS SGT propagation'], ['w2', 'WE-02, côté LAN', 'cts manual'], ['b2', 'BN-E1, trunk', 'cts manual']];
  el.innerHTML = '<div class="game so-g"><p class="pickq">CAM-E1 (entrepôt) envoie sa vidéo à NVR-01 (siège). Fais arriver son <b>SGT 30</b>, et regarde ce que coûte un maillon oublié.</p><div class="so-gate five" role="group" aria-label="Maillons"></div><div class="so-out2" aria-live="polite"></div><p class="so-stt" aria-live="polite"></p><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => {
    const X = NS.whatIf(L, C => { const t = on => on ? { sgt: 2, trusted: true } : null; C.R['BN-01'].ifs['Te1/0/12'].inline = t(S.b1); C.R['WE-01'].ifs['Gi0/0/1'].inline = t(S.w1); C.R['BN-E1'].ifs['Te1/0/12'].inline = t(S.b2); C.R['WE-02'].ifs['Gi0/0/1'].inline = t(S.w2); C.R['WE-01'].wan.prop = C.R['WE-02'].wan.prop = S.p; }), f = NS.flow(X, 'CAM-E1', 'NVR-01', { app: { p: 'tcp', d: 554 } }), all = Object.values(S).every(Boolean), mis = S.b1 !== S.w1 || S.b2 !== S.w2, st = !f.ok ? 'cut' : f.sgt === 30 ? 'tag' : 'bare'; seen.add(st);
    $(el, '.so-gate').innerHTML = M.map(([k, t, c]) => `<button type="button" data-k="${k}" aria-pressed="${S[k]}"><span>${t}</span><small><code>${c}</code></small></button>`).join('');
    $(el, '.so-out2').innerHTML = [['Le trafic passe', f.ok], ['Le SGT arrive', f.ok && f.sgt === 30]].map(([t, x]) => `<div class="${x ? 'on' : ''}">${t}<small>${x ? 'oui' : 'non'}</small></div>`).join('');
    $(el, '.so-stt').innerHTML = mis ? '<b>Un trunk étiqueté d\'un seul côté.</b> Les trames ne se comprennent plus, la session BGP tombe : la vidéo est coupée.' : st === 'tag' ? '<b>De bout en bout.</b> VXLAN, en-tête CMD, IPsec, en-tête CMD, VXLAN : cinq transports, une étiquette.' : 'La vidéo passe, et l\'étiquette se perd en route. Personne ne se plaint : c\'est le plus dangereux des trois états.';
    if (all && !won && seen.has('cut')) { won = true; fb(el, true, 'Les trois états sont vus : <b>nu</b>, <b>coupé</b>, <b>étiqueté</b>. On règle les deux bouts d\'un trunk dans la même minute, et on teste ce qui doit être <b>refusé</b>.'); solve(); }
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-k]'); if (!t) return; const k = t.dataset.k; S[k] = !S[k]; draw(); const f = $(el, `[data-k="${k}"]`); if (f) f.focus({ preventScroll: true }); }); draw(); fb(el, true, 'Active les maillons un par un.');
};

// ---------------------------------------------------------------- somtx : remplir la matrice, réponse comprise
W.somtx = (el, o = {}, solve = () => {}) => {
  const L = net({ net: 'hall', fault: X => { X.pol = {}; } }), C = ['Default', 'Permit IP', 'Deny IP', 'Permit_Impression'], KS = ['20>60', '60>20', '10>60'], T = { '20>60': 'Billetterie vers Imprimantes', '60>20': 'Imprimantes vers Billetterie', '10>60': 'Collaborateurs vers Imprimantes' }, V = { '20>60': 'Default', '60>20': 'Default', '10>60': 'Default' }; let g = 0;
  const run = X => { const t = (s, d, p, q = 'tcp') => NS.flow(X, s, d, { app: { p: q, d: p } }).ok; return { bp: t('PC-BILLET', 'IMP-02', 9100), bs: t('PC-BILLET', 'IMP-02', 22), cp: t('PC-LEA', 'IMP-02', 9100), cs: t('PC-LEA', 'IMP-02', 22) }; };
  const GOAL = [['La Billetterie imprime, et n\'ouvre <b>rien d\'autre</b> sur l\'imprimante.', r => r.bp && !r.bs, 'Le contrat est dans la case <b>aller</b>. La case retour est restée au défaut, Permit IP : la réponse passe.'], ['Par souci de symétrie, un collègue met le <b>même contrat</b> dans la case retour. Fais-le, et regarde.', () => V['60>20'] === 'Permit_Impression' && V['20>60'] === 'Permit_Impression', 'Plus rien n\'imprime. La réponse part <b>du</b> port 9100 vers un port quelconque : « dst eq 9100 » ne la reconnaît pas, et le refus implicite la jette. Une SGACL n\'a pas de mémoire.'], ['Répare, puis donne le même droit aux <b>Collaborateurs</b>, sans rien leur ouvrir de plus.', r => r.bp && !r.bs && r.cp && !r.cs, 'Deux cases, un seul contrat réutilisé. C\'est l\'intérêt d\'un contrat : on l\'écrit une fois.']];
  el.innerHTML = '<div class="game so-g"><p class="pickq" aria-live="polite"></p><div class="so-gl"></div><div class="so-out2" aria-live="polite"></div><div class="gfb" aria-live="polite"></div></div>';
  $(el, '.so-gl').innerHTML = KS.map(k => `<label>${T[k]}<select data-k="${k}" aria-label="${T[k]}">${C.map((c, i) => `<option value="${i}">${c}</option>`).join('')}</select></label>`).join('');
  const draw = () => { const X = NS.whatIf(L, Z => { for (const k of KS) if (V[k] !== 'Default') Z.pol[k] = V[k]; }), r = run(X); $(el, '.so-out2').innerHTML = [['Billetterie imprime', r.bp], ['Billetterie ouvre SSH', r.bs], ['Collaborateurs impriment', r.cp], ['Collaborateurs ouvrent SSH', r.cs]].map(([t, x]) => `<div class="${x ? 'on' : ''}">${t}<small>${x ? 'passe' : 'refusé'}</small></div>`).join(''); if (GOAL[g] && GOAL[g][1](r)) { fb(el, true, GOAL[g][2]); g++; if (g === GOAL.length) solve(); } $(el, '.pickq').innerHTML = GOAL[g] ? `<b>Étape ${g + 1} sur 3.</b> ${GOAL[g][0]}` : '<b>Terminé.</b> La politique par défaut est Permit IP : tout ce que tu n\'écris pas passe.'; };
  el.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { V[k] = C[+e.target.value]; draw(); } }); draw(); fb(el, true, 'Choisis un contrat dans chaque case. Politique par défaut : Permit IP.');
};

// ---------------------------------------------------------------- sodoc : dossier de conception (module Design)
// opts : { docs: [[titre, HTML]], rounds: [{ q, o: [...], a, w }] } — les documents restent visibles ; toutes les propositions marchent, une seule respecte tout
W.sodoc = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="so-g"><div class="so-docs">${o.docs.map(([t, b]) => `<article class="so-doc"><h5>${t}</h5>${b}</article>`).join('')}</div><div data-r></div></div>`;
  rounds($(el, '[data-r]'), o.rounds, (b, r, done) => { b.innerHTML = `<div class="so-g"><p class="pickq">${r.q}</p><div class="so-lay">${r.o.map((x, j) => `<button type="button" data-j="${j}"><b>${'ABCD'[j]}</b><span>${x}</span></button>`).join('')}</div></div>`; b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; b.querySelectorAll('[data-j]').forEach((x, j) => { x.disabled = true; if (j === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); done(+t.dataset.j === r.a, r.w); }); }, solve, o.intro || 'Lis les documents d\'abord. Toutes les propositions fonctionnent ; une seule respecte toutes les exigences.');
};
NS.NETS = NETS; NS.net = net;
})(typeof window !== 'undefined' ? window : globalThis);
/* Uptime, cours btsroutage : mini-jeux et réseaux des leçons. Rien n'est recopié : le terminal guidé, le suivi de paquet,
   les pannes et les listes de filtrage interrogent le simulateur du cours (G.BTR), le même que dans les missions.
   btrTerm : terminal guidé · btrLire : lire une vraie sortie · btrSuivi : suivre un paquet · btrPanne : provoquer une panne ·
   btrMasque : régler un masque générique · btrListe : ordonner une liste · btrRetour : rendre une réponse au bon poste ·
   btrImpact : étude d'impact · btrRapport : écrire pour un destinataire · btrTrace : trace pour le portfolio. */
(function (G) {
'use strict';
const X = G.BTR, E = X.E, W = X.W, K = G.GAMEKIT, esc = K.esc, J = G.GAMES, P = X.LABP;
const $ = (r, s) => r.querySelector(s), n2ip = X.n2ip, ip2n = X.ip2n;
const fb = (el, ok, h) => { const f = $(el, '.gfb'); f.className = 'gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = h; };
const lock = (b, sel) => { b.dataset.lock = 1; b.querySelectorAll(sel).forEach(x => { x.disabled = true; }); };

// ================================================================ réseaux des leçons
const N = X.N = {}, S30 = 'ip route 10.10.30.0 255.255.255.0 10.10.250.2', S40 = 'ip route 10.10.40.0 255.255.255.0 10.10.251.2';
const H4 = ['PC-COM07', 'SRV-FICHIERS', 'CAISSE-BOUT01', 'PC-BILL01', 'SITE-FOURN'];
const O1 = P.OSPF('1.1.1.1', [0, 1, 2], ' default-information originate\n'), O2 = P.OSPF('2.2.2.2', [1, 3]), O3 = P.OSPF('3.3.3.3', [1, 2]);
// les trois sites, avec les routes écrites à la main ; o.sec ajoute les routes de secours, o.oubli laisse le stade sans route vers la boutique
N.trois = (o = {}) => W.net({ hosts: o.hosts || H4, cfg: { Box: W.box, 'rt-siege': W.siege({ plus: [S30, S40, o.sec ? S30.replace('250.2', '251.2') + ' 200' : ''].join('\n') }), 'rt-boutique': W.boutique({ plus: 'ip route 0.0.0.0 0.0.0.0 10.10.250.1' + (o.sec ? '\nip route 0.0.0.0 0.0.0.0 10.10.252.2 200' : '') }), 'rt-stade': W.stade({ plus: 'ip route 0.0.0.0 0.0.0.0 10.10.251.1' + (o.sec && !o.oubli ? '\nip route 10.10.30.0 255.255.255.0 10.10.252.1' : '') }) } });
// les trois sites en OSPF ; o.b et o.s : configuration en plus sur la boutique et le stade
N.ospf = (o = {}) => W.net({ hosts: o.hosts || H4, cfg: { Box: W.box, 'rt-siege': W.siege({ plus: O1 + (o.g || '') }), 'rt-boutique': W.boutique({ plus: O2 + (o.b || '') }), 'rt-stade': W.stade({ plus: O3 + (o.s || '') }) } });
// sortie directe vers l'opérateur : sans traduction (o.nu), avec traduction, avec publication (o.pub)
N.nat = (o = {}) => W.net({ hosts: o.hosts || ['PC-COM07', 'SRV-WEB01', 'CAISSE-BOUT01', 'SITE-FOURN', 'PC-TEST4G'], traffic: o.traffic, cfg: { 'rt-siege': o.nu ? W.siege({ wan: true, plus: P.OSPF('1.1.1.1', [1, 2], ' default-information originate\n') + (o.plus || '') }) : P.SO({ natc: o.natc, plus: o.plus }), 'rt-boutique': W.boutique({ plus: O2 }) } });
N.acl = (o = {}) => W.net({ hosts: ['SRV-FICHIERS', 'SRV-DNS01', 'CAISSE-BOUT01', 'BORNE-CLIENT01', 'SITE-FOURN'], cfg: { 'rt-siege': P.SO(), 'rt-boutique': W.boutique({ plus: O2 + (o.b || '') }) } });
// maquette à deux routeurs de labo : une liaison, un réseau de chaque côté
N.labo = (a = '', b = '') => ({ devs: ['rt-labo1', 'rt-labo2'], hosts: { 'PC-LABO01': { ip: '10.10.91.11/24', gw: '10.10.91.1' }, 'PC-LABO02': { ip: '10.10.92.12/24', gw: '10.10.92.1', svc: ['tcp/80'] } }, segs: [{ id: 'l1', kind: 'lan', ends: ['PC-LABO01', 'rt-labo1:Gi0/0/1'] }, { id: 'l2', kind: 'lan', ends: ['PC-LABO02', 'rt-labo2:Gi0/0/1'] }, { id: 'lien', ends: ['rt-labo1:Gi0/0/0', 'rt-labo2:Gi0/0/0'] }],
  cfg: { 'rt-labo1': `hostname rt-labo1\n${P.port(0, 'Vers rt-labo2', '10.10.99.1', '255.255.255.0')}\n${P.port(1, 'Postes', '10.10.91.1', '255.255.255.0')}\n${a}`, 'rt-labo2': `hostname rt-labo2\n${P.port(0, 'Vers rt-labo1', '10.10.99.2', '255.255.255.0')}\n${P.port(1, 'Postes', '10.10.92.1', '255.255.255.0')}\n${b}` } });
// deux routeurs au siège, une passerelle virtuelle ; o.c1 et o.c2 : lignes de l'interface côté postes
N.duo = (o = {}) => ({ devs: ['rt-siege', 'rt-siege2'], hosts: { 'PC-COM07': { ip: '10.10.10.61/24', gw: '10.10.10.1' }, 'SITE-FOURN': W.HO['SITE-FOURN'] }, cloud: { wan: { WAN1: { gw: '203.0.113.1', net: '203.0.113.0/29' }, WAN2: { gw: '198.51.100.1', net: '198.51.100.0/29' } } },
  segs: [{ id: 'users', kind: 'lan', ends: ['PC-COM07', 'rt-siege:Gi0/0/1', 'rt-siege2:Gi0/0/1'] }, { id: 'WAN1', ends: ['rt-siege:Gi0/0/0', 'internet:WAN1'] }, { id: 'WAN2', ends: ['rt-siege2:Gi0/0/0', 'internet:WAN2'] }, { id: 'INET', kind: 'lan', ends: ['SITE-FOURN', 'internet:INET'] }],
  cfg: Object.fromEntries([['rt-siege', '203.0.113.', 2, o.c1], ['rt-siege2', '198.51.100.', 3, o.c2]].map(([n, w, k, c]) => [n, `hostname ${n}\ntrack 1 interface g0/0/0 line-protocol\n${P.port(0, 'Operateur', w + 2, '255.255.255.248', ' ip nat outside\n')}\n${P.port(1, 'Utilisateurs', '10.10.10.' + k, '255.255.255.0', ' ip nat inside\n' + (c || ''))}\nip access-list standard NAT-AURORA\n permit 10.10.0.0 0.0.255.255\nip nat inside source list NAT-AURORA interface g0/0/0 overload\nip route 0.0.0.0 0.0.0.0 ${w}1`])) });
const POS = X.POS = { trois: W.POS, labo: { 'PC-LABO01': [70, 150], l1: [170, 150], 'rt-labo1': [290, 150], 'rt-labo2': [480, 150], l2: [600, 150], 'PC-LABO02': [695, 150] }, duo: { 'PC-COM07': [80, 165], users: [215, 165], 'rt-siege': [390, 80], 'rt-siege2': [390, 250], internet: [575, 165], 'SITE-FOURN': [690, 165] } };
const SEG = { l1: 'Réseau 91', l2: 'Réseau 92', users: 'Utilisateurs' };
const mk = (net, view) => E.createLab({ id: 'btsroutage-lecon', view: view || '', net });
// sortie réelle d'une commande sur un réseau de leçon, après d'éventuelles commandes préparatoires sur d'autres machines
X.sortie = (net, dev, cmd, pre = []) => { const L = mk(net); X.compute(L); for (const [d, c] of pre) { const T = E.session(L, d); if (X.isDev(L.D[d])) E.exec(T, 'enable'); E.exec(T, c); } const S = E.session(L, dev); if (X.isDev(L.D[dev])) E.exec(S, 'enable'); return (E.exec(S, cmd).out || '').replace(/^\n+|\n+$/g, ''); };
// étape validée par la commande tapée, abréviations comprises, si l'outil ne l'a pas refusée
X.tape = re => (L, A, l) => l.ok && re.test(l.cmd.replace(/^do\s+/i, '').replace(/\s+/g, ' '));

// ================================================================ 1. terminal guidé
/* opts = { net, devs: [...], steps: [{ dev?, t, c(L, A, last), sol }], end? } ; last = { dev, cmd, out, ok } */
J.btrTerm = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net()), devs = o.devs, T = {}; let cur = devs[0], k = 0, done = false;
  devs.forEach(n => { T[n] = { S: E.session(L, n), buf: X.isDev(L.D[n]) ? `${n}, console simulée. « ? » montre la suite, Tab complète.\n` : `${n}, PowerShell simulé. Tape help pour la liste des outils.\n`, h: [], p: -1 }; if (!o.zero && X.isDev(L.D[n])) E.exec(T[n].S, 'enable'); });
  el.innerHTML = `<div class="btr-g"><p class="btr-task" aria-live="polite"></p>${devs.length > 1 ? `<div class="btr-tabs" role="tablist" aria-label="Machines">${devs.map(n => `<button type="button" role="tab" data-d="${n}">${n}</button>`).join('')}</div>` : ''}<div class="btr-term"><pre class="btr-scr" tabindex="0" aria-label="Sortie du terminal"></pre><label class="btr-line"><span class="btr-pr"></span><input type="text" class="btr-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande"></label></div><div class="btr-row"><button type="button" class="btn ghost sm btr-hint">Montre-moi la commande</button><button type="button" class="btn ghost sm btr-zero">Recommencer</button><span class="btr-steps"></span></div></div>`;
  const scr = $(el, '.btr-scr'), inp = $(el, '.btr-in'), pr = $(el, '.btr-pr');
  const paint = b => esc(b).split('\n').map(x => /^\[Aide\]/.test(x) ? `<span class="btr-aid">${x}</span>` : x).join('\n');
  const draw = () => {
    const t = T[cur]; scr.innerHTML = paint(t.buf); scr.scrollTop = scr.scrollHeight; pr.textContent = t.ask || E.prompt(t.S);
    el.querySelectorAll('[data-d]').forEach(b => { const on = b.dataset.d === cur; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $(el, '.btr-steps').textContent = done ? 'Terminé' : `Étape ${k + 1} sur ${o.steps.length}`; $(el, '.btr-hint').hidden = done;
    $(el, '.btr-task').innerHTML = done ? `<b>Réussi.</b> ${o.end || 'Tu peux continuer à explorer ce terminal.'}` : `${o.steps[k].dev && devs.length > 1 ? `<b>${o.steps[k].dev}</b> : ` : ''}${o.steps[k].t}`;
  };
  const run = cmd => {
    const t = T[cur], p = t.ask || E.prompt(t.S); t.buf += p + cmd + '\n'; if (cmd.trim()) t.h.push(cmd); t.p = -1; const r = E.exec(t.S, cmd) || {}; t.ask = r.ask || null; if (r.clear) t.buf = ''; if (r.out) t.buf += r.out.replace(/\n+$/, '') + '\n';
    const log = (L.R[cur] && L.R[cur].out.splice(0)) || []; if (log.length) t.buf += log.join('\n') + '\n'; for (const n of devs) if (n !== cur && L.R[n]) { const x = L.R[n].out.splice(0); if (x.length) T[n].buf += x.join('\n') + '\n'; }
    const last = { dev: cur, cmd: cmd.trim(), out: r.out || '', ok: !/\[Aide\]|^% /m.test(r.out || '') };
    if (!done && k < o.steps.length) { const s = o.steps[k]; let y = false; if (!s.dev || s.dev === cur) try { y = !!s.c(L, E.api, last); } catch (e) { y = false; } if (y) { k++; const z = o.steps[k]; if (z && z.dev && z.dev !== cur) cur = z.dev; if (!z) { done = true; solve(); } } } draw();
  };
  inp.addEventListener('keydown', e => {
    const t = T[cur]; if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = inp.value; inp.value = ''; run(v); } else if (e.key === 'Tab' && inp.value.trim()) { e.preventDefault(); const c = E.complete(t.S, inp.value); if (c) inp.value = c; }
    else if (e.key === '?' && t.S.kind === 'ios') { e.preventDefault(); t.buf += E.prompt(t.S) + inp.value + '?\n' + E.help(t.S, inp.value) + '\n'; draw(); } else if (e.key === 'ArrowUp' && t.h.length) { e.preventDefault(); t.p = t.p < 0 ? t.h.length - 1 : Math.max(0, t.p - 1); inp.value = t.h[t.p]; }
  });
  $(el, '.btr-zero').addEventListener('click', () => J.btrTerm(el, o, solve));
  $(el, '.btr-hint').addEventListener('click', () => { const s = o.steps[k]; if (s.dev) cur = s.dev; draw(); inp.value = s.sol; inp.focus({ preventScroll: true }); });
  if (devs.length > 1) $(el, '.btr-tabs').addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { cur = d.dataset.d; draw(); inp.focus({ preventScroll: true }); } });
  scr.addEventListener('click', () => { if (!String(G.getSelection ? G.getSelection() : '')) inp.focus({ preventScroll: true }); }); draw();
  el._btr = { run, sol: () => o.steps[k] && o.steps[k].sol, dev: d => { cur = d; draw(); }, step: () => o.steps[k] };
};

// ================================================================ 2. lire une vraie sortie : cliquer la bonne ligne
/* rounds = [{ p, cmd, out: texte ou () => texte, a: /ligne attendue/, w }] */
J.btrLire = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  const ls = (typeof r.out === 'function' ? r.out() : r.out).split('\n'), good = ls.findIndex(x => r.a.test(x));
  b.innerHTML = `<div class="btr-g"><p>${r.p}</p><div class="btr-out" role="group" aria-label="Sortie de la commande"><div class="btr-cmd">${esc(r.cmd)}</div>${ls.map((x, i) => x.trim() ? `<button type="button" class="btr-ln" data-i="${i}">${esc(x)}</button>` : '<div class="btr-ln">&nbsp;</div>').join('')}</div></div>`; b.dataset.good = good;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; lock(b, '[data-i]'); const i = +t.dataset.i; $(b, `[data-i="${good}"]`).classList.add('btr-good'); if (i !== good) t.classList.add('btr-picked'); done(i === good, r.w); });
}, solve, o.intro || 'Clique la ligne qui contient la réponse.');

// ================================================================ 3. suivre un paquet, décision par décision
const WHY = { noroute: 'aucune ligne de sa table ne convient : il jette le paquet', acl: 'une liste de filtrage refuse le paquet', private: 'il jette tout paquet dont une adresse est privée', noarp: 'personne ne répond à cette adresse sur ce réseau', ttl: 'le paquet a tourné en rond jusqu\'à épuisement', nolink: 'le lien est coupé', 'isp-noroute': 'Internet ne connaît pas cette adresse', closed: 'aucun service n\'écoute sur ce port' };
const CODE = { C: 'réseau branché', S: 'route statique', O: 'apprise par OSPF', 'O IA': 'apprise par OSPF', 'O E2': 'sortie annoncée par OSPF' };
const pre32 = r => n2ip(r.p) + '/' + X.lenOf(r.m), pa = (ip, po, pr) => `<code>${n2ip(ip)}${pr === 'icmp' ? '' : ':' + po}</code>`;
function legs(L, t) { L.trail = []; const r = X.flow(L, t.from, ip2n(t.to), { pr: t.pr || 'icmp', dp: t.dp }), T = L.trail; L.trail = null; const out = []; let way = -1; for (const s of T) { if (s.start) way++; out.push(Object.assign({ way: Math.max(0, way) }, s)); } if (r.why === 'closed' && out.length) { const z = out[out.length - 1]; delete z.end; z.fail = 'closed'; } const cap = out.length > 14 && out[out.length - 1].fail === 'ttl' ? out.slice(0, 8).concat(out[out.length - 1]) : out; return { r, steps: cap }; }
function tell(s) {
  const q = s.p, n = s.n === 'internet' ? 'L\'opérateur' : `<b>${s.n}</b>`;
  if (s.fail) return `${n} : ${WHY[s.fail.replace('gw-', '')] || 'le paquet est perdu'}.${s.acl ? ` La liste s'appelle <code>${esc(s.acl)}</code>.` : ''}`; if (s.end) return `${n} reçoit le paquet. ${s.way ? 'La réponse est arrivée : l\'échange est complet.' : 'Il prépare sa réponse, qui repart dans l\'autre sens.'}`;
  if (s.start) return s.nh === q.d ? `${n} : la destination est dans son propre réseau, il livre en direct.` : `${n} : la destination est ailleurs, il confie le paquet à sa passerelle <code>${n2ip(s.nh)}</code>.`;
  const r = s.route, w = s.was, o = []; if (s.aclIn) o.push(`La liste <code>${esc(s.aclIn)}</code> le laisse entrer.`); if (w.d !== q.d) o.push(`Traduction : la destination ${pa(w.d, w.dp, w.pr)} devient ${pa(q.d, q.dp, q.pr)}.`);
  o.push(`Ligne choisie : <code>${pre32(r)}</code>, ${CODE[r.code]}${r.nh != null ? `, par <code>${n2ip(r.nh)}</code>` : ', livraison directe'}.`); if (w.s !== q.s) o.push(`Traduction : la source ${pa(w.s, w.sp, w.pr)} devient ${pa(q.s, q.sp, q.pr)}.`); return `${n}. ${o.join(' ')}`;
}
/* opts = { net, pos?, view?, trips: [{ t, from, to, pr?, dp?, q, o, a, w }] } */
J.btrSuivi = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net(), o.view), lab = { pos: o.pos || POS.trois, seg: Object.assign({}, W.NOMS, SEG), routers: {}, vb: o.vb }; let k = 0, i = 0, T = null;
  el.innerHTML = '<div class="btr-g"><p class="btr-task" aria-live="polite"></p><div class="btr-topo"><svg class="tsvg" role="img" aria-label="Schéma du réseau et trajet du paquet"></svg></div><div class="btr-hdr" aria-live="polite"></div><div class="btr-row"><button type="button" class="btn sm btr-next">Étape suivante</button><span class="btr-steps"></span></div><div class="btr-ch" role="group" aria-label="Réponses"></div><div class="gfb"></div><div class="rnext"><button type="button" class="btn btr-go" hidden>Paquet suivant</button></div></div>';
  const svg = $(el, 'svg'), at = n => lab.pos[n], mid = (a, b) => { const s = L.segs.find(g => [a, b].every(n => g.ends.some(e => e.d === n))); return s && lab.pos[s.id]; };
  const path = l => { const pts = []; l.forEach((s, j) => { const m = j && l[j - 1].n !== s.n && mid(l[j - 1].n, s.n); if (m) pts.push(m); if (at(s.n)) pts.push(at(s.n)); }); return pts; };
  const draw = () => {
    const s = T.steps[i], q = s.p, back = s.way, fin = i === T.steps.length - 1, was = s.was || q; E.drawTopo(svg, lab, L, s.n, G.ROUTER_SVG, esc);
    const go = path(T.steps.slice(0, i + 1).filter(x => x.way === back)), pt = go[go.length - 1] || [0, 0]; svg.innerHTML += `<polyline class="btr-way ${back ? 'back' : ''}" points="${go.map(p => p.join(',')).join(' ')}"/><g class="btr-pkt ${s.fail ? 'ko' : back ? 'back' : ''}" transform="translate(${pt[0]},${Math.max(14, pt[1] - 26)})"><rect x="-31" y="-11" width="62" height="22" rx="11"/><text y="4">${s.fail ? 'perdu' : back ? 'réponse' : 'paquet'}</text></g>`;
    $(el, '.btr-hdr').innerHTML = `<div class="btr-env"><span>De ${pa(q.s, q.sp, q.pr)}</span><span>Vers ${pa(q.d, q.dp, q.pr)}</span><em>${{ icmp: 'ping', tcp: 'TCP', udp: 'UDP' }[q.pr]}, ${back ? 'retour' : 'aller'}</em>${was.s !== q.s || was.d !== q.d ? '<em class="chg">adresse réécrite</em>' : ''}</div><p>${tell(s)}</p>`;
    $(el, '.btr-steps').textContent = `Étape ${i + 1} sur ${T.steps.length}`; $(el, '.btr-next').disabled = fin; if (fin && !$(el, '.btr-ch').children.length) ask();
  };
  const ask = () => { const t = o.trips[k], c = $(el, '.btr-ch'); c.innerHTML = `<p>${t.q}</p>` + t.o.map((x, j) => `<button type="button" class="btn btr-opt" data-j="${j}">${x}</button>`).join(''); c.dataset.good = t.a; fb(el, true, 'Le trajet est fini. Une question avant la suite.'); };
  const load = () => { const t = o.trips[k]; T = legs(L, t); i = 0; const c = $(el, '.btr-ch'); c.innerHTML = ''; delete c.dataset.lock; $(el, '.btr-go').hidden = true; $(el, '.btr-task').innerHTML = `<b>Trajet ${k + 1} sur ${o.trips.length}.</b> ${t.t}`; fb(el, true, 'Avance pas à pas, et lis ce que décide chaque machine.'); draw(); };
  $(el, '.btr-next').addEventListener('click', () => { if (i < T.steps.length - 1) { i++; draw(); } });
  $(el, '.btr-ch').addEventListener('click', e => { const b = e.target.closest('[data-j]'), c = $(el, '.btr-ch'); if (!b || c.dataset.lock) return; lock(c, 'button'); const t = o.trips[k], j = +b.dataset.j; $(c, `[data-j="${t.a}"]`).classList.add('btr-good'); if (j !== t.a) b.classList.add('btr-picked'); fb(el, j === t.a, `<b>${j === t.a ? 'Exact.' : 'Non.'}</b> ${t.w}`); if (k < o.trips.length - 1) { $(el, '.btr-go').hidden = false; $(el, '.btr-go').focus({ preventScroll: true }); } else solve(); });
  $(el, '.btr-go').addEventListener('click', () => { k++; load(); }); load();
};

// ================================================================ 4. provoquer une panne et observer
/* opts = { net, view, pos, acts: [{ t, off, d, i } ou { t, off, on(L), undo(L) }], goals: [{ t, c(L, A), w }], info(L, A) } */
J.btrPanne = (el, o = {}, solve = () => {}) => {
  const L = mk(o.net(), o.view), A = E.api, st = o.acts.map(() => false), lab = { pos: o.pos || POS.trois, seg: Object.assign({}, W.NOMS, SEG), routers: {} }; let k = 0;
  const set = (a, v) => a.d ? (L.D[a.d].ifs[a.i].shut = v) : v ? a.on(L) : a.undo(L);
  el.innerHTML = `<div class="btr-g"><p class="btr-task" aria-live="polite"></p><div class="btr-topo"><svg class="tsvg" role="img" aria-label="Schéma du réseau"></svg></div><div class="btr-info" aria-live="polite"></div><div class="btr-row btr-acts">${o.acts.map((a, i) => `<button type="button" class="btn ghost sm" data-i="${i}" aria-pressed="false">${a.t}</button>`).join('')}</div><div class="gfb"></div></div>`;
  const draw = () => { E.drawTopo($(el, 'svg'), lab, L, null, G.ROUTER_SVG, esc); $(el, '.btr-info').innerHTML = o.info(L, A); el.querySelectorAll('[data-i]').forEach((b, i) => { b.setAttribute('aria-pressed', st[i]); b.classList.toggle('btr-on', st[i]); b.innerHTML = st[i] ? o.acts[i].off : o.acts[i].t; }); $(el, '.btr-task').innerHTML = k < o.goals.length ? `<b>Défi ${k + 1} sur ${o.goals.length}.</b> ${o.goals[k].t}` : '<b>Tous les défis sont relevés.</b> Continue à jouer avec le réseau, ou passe à la suite.'; };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; st[i] = !st[i]; set(o.acts[i], st[i]); L.t += 45; X.compute(L); if (k < o.goals.length && o.goals[k].c(L, A)) { fb(el, true, `<b>Oui.</b> ${o.goals[k].w}`); k++; if (k === o.goals.length) solve(); } draw(); });
  draw(); fb(el, true, o.intro || 'Les boutons agissent sur le réseau. Le schéma et le cadre montrent le résultat.');
};
// où passe-t-on ? noms des routeurs traversés, pour le cadre des pannes
X.chemin = (L, from, to) => { const r = X.api.flow(L, from, to); return r.ok ? r.hops.slice(0, -1).map(h => h.n === 'internet' ? 'opérateur' : h.n).join(', puis ') : null; };

// ================================================================ 5. régler un masque générique
/* goals = [{ t, net, l, adr: [[ip, étiquette, voulu]], w }] : le curseur change la longueur, les adresses s'allument */
J.btrMasque = (el, o = {}, solve = () => {}) => {
  let k = 0, l = 30, ok = false; const bits = n => n2ip(n).split('.').map(x => (+x).toString(2).padStart(8, '0'));
  el.innerHTML = `<div class="btr-g"><p class="btr-task" aria-live="polite"></p><label class="btr-sl"><span>Bits à comparer</span><input type="range" min="8" max="32" step="1" value="30"><output></output></label><div class="btr-bits" aria-hidden="true"></div><div class="btr-duo"><div><small>Masque de réseau</small><code class="m"></code></div><div><small>Masque générique</small><code class="w"></code></div><div><small>À écrire</small><code class="c"></code></div></div><div class="btr-adr" aria-live="polite"></div><div class="btr-row"><button type="button" class="btn sm btr-ok">C'est mon réglage</button></div><div class="gfb"></div></div>`;
  const inp = $(el, 'input'), q = () => o.goals[k], hit = ip => X.same(ip2n(ip), ip2n(q().net), X.maskOf(l)), wc = () => (~X.maskOf(l)) >>> 0;
  const draw = () => {
    l = +inp.value; const g = q(); $(el, 'output').textContent = l; $(el, '.m').textContent = n2ip(X.maskOf(l)); $(el, '.w').textContent = n2ip(wc()); $(el, '.c').textContent = `${n2ip(X.netOf(ip2n(g.net), X.maskOf(l)))} ${n2ip(wc())}`;
    $(el, '.btr-bits').innerHTML = bits(wc()).map(b => `<span>${b.split('').map(x => `<i class="${x === '1' ? 'x' : ''}">${x}</i>`).join('')}</span>`).join('');
    $(el, '.btr-adr').innerHTML = g.adr.map(([ip, t, want]) => { const h = hit(ip); return `<div class="${h ? 'on' : ''}"><code>${ip}</code><span>${t}</span><b>${h ? 'désignée' : 'ignorée'}</b><em>${want ? 'à désigner' : 'à laisser'}</em></div>`; }).join(''); $(el, '.btr-task').innerHTML = ok ? '<b>Terminé.</b> Tu sais écrire un masque générique.' : `<b>Réglage ${k + 1} sur ${o.goals.length}.</b> ${g.t}`;
  };
  inp.addEventListener('input', draw);
  $(el, '.btr-ok').addEventListener('click', () => { if (ok) return; const g = q(), bad = g.adr.find(([ip, , w]) => hit(ip) !== !!w); if (bad) { fb(el, false, bad[2] ? `<code>${bad[0]}</code> devrait être désignée. Tu compares trop de bits : baisse le curseur.` : `<code>${bad[0]}</code> est désignée à tort. Compare davantage de bits : monte le curseur.`); return; } if (l !== g.l) { fb(el, false, `Les adresses affichées sont bien triées, mais ce n'est pas la taille du réseau : c'est un /${g.l}. Ajuste.`); return; }
    if (k < o.goals.length - 1) { k++; inp.value = 30; draw(); fb(el, true, `<b>Oui.</b> ${g.w} Réglage suivant.`); } else { ok = true; $(el, '.btr-ok').disabled = true; draw(); fb(el, true, `<b>Oui.</b> ${g.w}`); solve(); } });
  draw(); fb(el, true, 'Un 0 du masque générique veut dire « compare ce bit », un 1 veut dire « ignore-le ».'); el._btr = { set: v => { inp.value = v; draw(); }, goal: () => q().l };
};

// ================================================================ 6. mettre une liste de filtrage dans l'ordre
/* opts = { intro, lines: ['permit …', …], tests: [{ t, p: { pr, s, d, sp?, dp? }, want }], best: [ordre], end } : évaluée par le vrai moteur */
J.btrListe = (el, o = {}, solve = () => {}) => {
  let R = o.lines.map((t, i) => ({ t, on: true, i })), won = false; const pk = p => Object.assign({ sp: 50000 }, p, { s: ip2n(p.s), d: ip2n(p.d) });
  const calc = () => { const L = mk(N.labo()), S = E.session(L, 'rt-labo1'); ['enable', 'conf t', 'ip access-list extended ESSAI', ...R.filter(r => r.on).map(r => r.t)].forEach(c => E.exec(S, c)); const d = L.D['rt-labo1'], a = d.acl.ESSAI; return o.tests.map(t => { const e = a.ent.find(x => X.aceHit(x, pk(t.p), false)); return { ok: e ? e.act === 'permit' : false, line: e ? a.ent.indexOf(e) + 1 : 0 }; }); };
  el.innerHTML = `<div class="btr-g"><p>${o.intro}</p><ol class="btr-acl"></ol><p class="btr-end">Puis, toujours, le refus final que personne n'écrit : <code>deny ip any any</code></p><div class="btr-tests" aria-live="polite"></div><div class="gfb"></div></div>`;
  const draw = foc => {
    let n = 0; $(el, '.btr-acl').innerHTML = R.map((r, i) => `<li class="${r.on ? '' : 'off'}"><span class="n">${r.on ? ++n * 10 : ''}</span><code>${esc(r.t)}</code><span class="b"><button type="button" data-m="-1" data-i="${i}" aria-label="Monter la ligne ${i + 1}" ${i ? '' : 'disabled'}>▲</button><button type="button" data-m="1" data-i="${i}" aria-label="Descendre la ligne ${i + 1}" ${i < R.length - 1 ? '' : 'disabled'}>▼</button><button type="button" data-x="${i}" aria-pressed="${!r.on}">${r.on ? 'Retirer' : 'Remettre'}</button></span></li>`).join('');
    const V = calc(), good = V.every((v, i) => v.ok === !!o.tests[i].want); $(el, '.btr-tests').innerHTML = o.tests.map((t, i) => { const y = V[i].ok === !!t.want; return `<div class="${y ? 'y' : 'n'}"><span>${t.t}</span><b>${V[i].ok ? 'passe' : 'refusé'}</b><em>${V[i].line ? 'ligne ' + V[i].line * 10 : 'refus final'}</em><i>${y ? 'conforme' : 'attendu : ' + (t.want ? 'passe' : 'refusé')}</i></div>`; }).join('');
    if (foc) { const b = $(el, foc); if (b) b.focus({ preventScroll: true }); } if (good && !won) { won = true; fb(el, true, `<b>Tous les essais sont conformes.</b> ${o.end || ''}`); solve(); } else if (!good) fb(el, false, 'Au moins un essai n\'est pas conforme. Quelle ligne décide pour lui ?');
  };
  $(el, '.btr-acl').addEventListener('click', e => { const m = e.target.closest('[data-m]'), x = e.target.closest('[data-x]'); if (m) { const i = +m.dataset.i, j = i + +m.dataset.m; if (!R[j]) return; [R[i], R[j]] = [R[j], R[i]]; draw(`[data-m="${m.dataset.m}"][data-i="${j}"]`); } else if (x) { R[+x.dataset.x].on = !R[+x.dataset.x].on; draw(`[data-x="${x.dataset.x}"]`); } });
  draw(); el._btr = { best: () => { R = o.best.map(i => ({ t: o.lines[i], on: true, i })).concat(o.lines.map((t, i) => ({ t, on: false, i })).filter(r => !o.best.includes(r.i))); draw(); } };
};

// ================================================================ 7. le routeur rend chaque réponse au bon poste
/* rows = [[poste, adresse, port interne, port public]] ; rounds = [{ from, dp, a: index ou -1, w }] */
J.btrRetour = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds, (b, r, done) => {
  b.innerHTML = `<div class="btr-g"><div class="btr-in-pkt"><span>Un paquet arrive d'Internet</span><div class="btr-env"><span>De <code>${r.from}</code></span><span>Vers <code>${o.pub}:${r.dp}</code></span></div></div><p>Quelle ligne de la table le concerne ?</p><div class="btr-nat" role="group"><div class="h"><span>Adresse publique</span><span>Adresse interne</span><span>Poste</span></div>${o.rows.map((x, i) => `<button type="button" data-j="${i}"><code>${o.pub}:${x[3]}</code><code>${x[1]}:${x[2]}</code><span>${x[0]}</span></button>`).join('')}<button type="button" data-j="-1" class="no">Aucune : le routeur le jette</button></div></div>`; b.dataset.good = r.a;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; lock(b, '[data-j]'); const j = +t.dataset.j; $(b, `[data-j="${r.a}"]`).classList.add('btr-good'); if (j !== r.a) t.classList.add('btr-picked'); done(j === r.a, r.w); });
}, solve, 'Compare le port de destination avec la première colonne.');

// ================================================================ 8. étude d'impact
/* rows = [{ e, d, a: 0|1|2, w }] : à modifier, à vérifier, rien à faire */
const IM = ['À modifier', 'À vérifier', 'Rien à faire'];
J.btrImpact = (el, o = {}, solve = () => {}) => {
  const v = o.rows.map(() => -1); let won = false;
  el.innerHTML = `<div class="btr-g"><p>${o.intro}</p><div class="btr-imp">${o.rows.map((r, i) => `<div class="r" data-r="${i}"><div><b>${r.e}</b>${r.d ? `<span>${r.d}</span>` : ''}</div><div class="c" role="group" aria-label="${esc(r.e.replace(/<[^>]+>/g, ''))}">${IM.map((t, j) => `<button type="button" data-i="${i}" data-j="${j}" aria-pressed="false">${t}</button>`).join('')}</div><p class="w" hidden></p></div>`).join('')}</div><div class="btr-row"><button type="button" class="btn sm btr-ok">Rendre l'étude</button></div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-j]'); if (b) { const i = +b.dataset.i; v[i] = +b.dataset.j; el.querySelectorAll(`[data-i="${i}"]`).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); const r = $(el, `[data-r="${i}"]`); r.classList.remove('y', 'n'); $(r, '.w').hidden = true; return; }
    if (!e.target.closest('.btr-ok')) return; const miss = v.filter(x => x < 0).length; if (miss) { fb(el, false, `Il reste ${miss} ligne${miss > 1 ? 's' : ''} sans avis. Une étude d'impact ne laisse pas de case vide.`); return; } let bad = 0;
    o.rows.forEach((r, i) => { const y = v[i] === r.a, d = $(el, `[data-r="${i}"]`), w = $(d, '.w'); if (!y) bad++; d.classList.toggle('y', y); d.classList.toggle('n', !y); w.hidden = false; w.innerHTML = y ? r.w : r.h || 'Pas tout à fait. Relis la configuration citée, et demande-toi ce que le changement y ferait.'; });
    if (bad) fb(el, false, `${bad} avis à revoir. Les lignes marquées donnent une piste.`); else { fb(el, true, `<b>Étude acceptée.</b> ${o.end || ''}`); if (!won) { won = true; solve(); } } });
  fb(el, true, 'Modifier : il faut changer un réglage. Vérifier : rien à changer, mais un essai s\'impose.');
};

// ================================================================ 9. écrire pour un destinataire
/* parts = [{ n, o: [textes], a, w }] ; choisir une phrase par partie, relire, corriger */
J.btrRapport = (el, o = {}, solve = () => {}) => {
  const v = o.parts.map(() => -1), uid = 'btr' + Math.random().toString(36).slice(2, 8); let won = false;
  el.innerHTML = `<div class="btr-g"><div class="btr-mail"><p><small>À</small> <b>${o.to}</b></p><p><small>Objet</small> <b>${o.obj}</b></p></div>${o.parts.map((p, i) => `<fieldset class="btr-part" data-p="${i}"><legend>${p.n}</legend>${p.o.map((t, j) => `<label><input type="radio" name="${uid}${i}" value="${j}"><span>${t}</span></label>`).join('')}<p class="w" hidden></p></fieldset>`).join('')}<div class="btr-row"><button type="button" class="btn sm btr-ok">Envoyer</button></div><div class="gfb"></div></div>`;
  el.addEventListener('change', e => { if (e.target.type !== 'radio') return; const f = e.target.closest('[data-p]'); v[+f.dataset.p] = +e.target.value; f.classList.remove('y', 'n'); $(f, '.w').hidden = true; });
  $(el, '.btr-ok').addEventListener('click', () => { if (v.includes(-1)) { fb(el, false, 'Il manque une partie. Un compte rendu incomplet déclenche toujours un appel.'); return; } let bad = 0; o.parts.forEach((p, i) => { const y = v[i] === p.a, f = $(el, `[data-p="${i}"]`), w = $(f, '.w'); if (!y) bad++; f.classList.toggle('y', y); f.classList.toggle('n', !y); w.hidden = y; w.innerHTML = p.w; }); if (bad) fb(el, false, `Avant d'envoyer, relis : ${bad} partie${bad > 1 ? 's ne conviennent' : ' ne convient'} pas à ce lecteur.`); else { fb(el, true, `<b>Envoyé.</b> ${o.end || ''}`); if (!won) { won = true; solve(); } } });
  fb(el, true, o.intro || 'Une phrase par partie. Pense à la personne qui va lire.');
};

// ================================================================ 10. trace pour le portfolio, gardée dans ce navigateur seulement
const F3 = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié'];
J.btrTrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id, uid = 'btrt' + Math.random().toString(36).slice(2, 7); let v = ['', '', ''], won = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  el.innerHTML = `<div class="btr-g"><p>Compétence travaillée : <b>${o.codes}</b>. Une phrase par case, comme si tu l'expliquais à un jury.</p>${F3.map((f, i) => `<label class="btr-ta" for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="btr-row"><button type="button" class="btn sm" data-save>Garder ma trace</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn ghost sm" data-ex aria-expanded="false">Voir un exemple</button></div><div class="btr-ex" hidden>${o.ex.map((x, i) => `<p><b>${F3[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb"></div></div>`;
  el.addEventListener('click', e => {
    const x = e.target.closest('[data-ex]'); if (x) { const d = $(el, '.btr-ex'); d.hidden = !d.hidden; x.setAttribute('aria-expanded', !d.hidden); return; } const t = [...el.querySelectorAll('textarea')].map(a => a.value.trim());
    if (e.target.closest('[data-copy]')) { const no = () => fb(el, false, 'Le navigateur bloque la copie. Sélectionne le texte à la main.'), p = G.navigator && G.navigator.clipboard && G.navigator.clipboard.writeText(F3.map((f, i) => `${f} : ${t[i]}`).join('\n')); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), no); else no(); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(a => a.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F3[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); $(el, `[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!won) { won = true; solve(); }
  });
  fb(el, true, 'Ni mot de passe, ni adresse publique réelle dans une trace : un portfolio se montre.');
};
})(typeof window !== 'undefined' ? window : globalThis);

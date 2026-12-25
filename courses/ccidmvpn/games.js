/* Uptime — cours CCIE « GRE et DMVPN Phase 3 à deux hubs » : mini-jeux propres au cours.
   Chaque verdict vient du modèle du simulateur (G.CDMV : états, chemins, minuteries, MTU), jamais d'une réponse figée ; les réponses
   se comparent par index ou identifiant, jamais par libellé affiché (la typographie de l'application change les espaces). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.CDMV, E = NS.ENGINE, LABS = NS.LABS;
const { rounds, fb, esc } = K, $ = (r, s) => r.querySelector(s);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const tasksHtml = l => `<ol class="cd-tasks">${l.map((t, i) => `<li data-t="${i}"><span class="cd-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
// Mémorise les consignes remplies ; appelle solve() une seule fois, quand toutes le sont
const tracker = (el, n, solve, win) => { const done = Array(n).fill(false); let won = false; return l => { l.forEach((v, i) => { if (v && !done[i]) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, win); solve(); } return won; }; };

// ------------------------------------------------------------ cdterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? } ; ran(regex, routeur?) : commande déjà tapée ?
W.cdterm = (el, o = {}, solve = () => {}) => {
  const lab = LABS.find(l => l.id === o.lab), L = o.solved ? solved(o.lab) : E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], T = {};
  for (const [r, t] of o.prep || []) play(L, r, t);
  for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; }
  el.innerHTML = `<div class="game cd cd-term">${tasksHtml(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="cd-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="cd-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, o.tasks.length, solve, `<b>C'est fait.</b> ${o.win || ''}`), ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show run\S*/, 'show run').replace(/^show int\S*/, 'show interfaces').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); mark(o.tasks.map(t => { try { return !!t.c(L, E.api, ran); } catch (e) { return false; } })); };
  const mount = $(el, '.cd-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="cd-out"></pre><input class="cd-in" aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const tab = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab(b.dataset.tab); T[b.dataset.tab].focus(); } });
  tab(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._cd = { L, exec: (r, t) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of t.split('\n')) { E.exec(S, l); on(r)(l); } } };
};

// ------------------------------------------------------------ cdspot : trouver dans une sortie la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.cdspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('cd');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="cd-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="cd-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l, y = A.includes(i); b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(y, r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ outils des bancs : des interrupteurs, un vrai petit réseau, des consignes
const labOf = id => LABS.find(l => l.id === id), conf = (L, r, t) => play(L, r, 'configure terminal\n' + t);
// Les réseaux « réparés » servent plusieurs fois : on rejoue la solution une seule fois, puis on repart de l'instantané
const done_ = {}, solved = id => { const lab = labOf(id); if (!done_[id]) { const L = E.createLab(lab); L.quiet = true; for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r].split('\n').filter(l => !/^(show|ping|traceroute|debug|undebug)/.test(l)).join('\n')); L.quiet = false; NS.compute(L); done_[id] = E.snapshot(L); } return E.restore(lab, done_[id]); };
const cold = L => { for (const X of [L, L.six]) { for (const c of Object.values(X.st.nh)) for (const [k, e] of Object.entries(c)) if (!e.reg) delete c[k]; X.st.pend = {}; } NS.compute(L); return L; };
const segs = (h, l) => `<h5 class="cd-h">${h}</h5><div class="cd-seg" role="group" aria-label="${h.replace(/<[^>]+>/g, '')}">${l.map(([k, v, t]) => `<button type="button" class="btn ghost sm" data-k="${k}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div>`;
const bench = (el, { goals, toggles, st, read, win, title, extra = '' }, solve) => {
  el.innerHTML = `<div class="game cd">${tasksHtml(goals)}<div class="cd-two"><div class="cd-card"><h5>${title}</h5>${extra}${toggles.map(x => segs(...x)).join('')}</div><div class="cd-res" aria-live="polite"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const mark = tracker(el, goals.length, solve, win);
  const draw = () => { el.querySelectorAll('[data-k]').forEach(b => { const y = String(st[b.dataset.k]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); const R = read(st); $(el, '.cd-res').innerHTML = R.html; if (!mark(R.goals)) fb(el, true, R.say); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; st[b.dataset.k] = b.dataset.v; draw(); });
  el.addEventListener('input', e => { if (e.target.dataset.r) { st[e.target.dataset.r] = +e.target.value; draw(); } }); draw();
};
const tbl = (h, rows) => `<div class="cd-scroll"><table class="cd-tbl"><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => Array.isArray(c) ? `<td class="${c[1] ? 'y' : 'n'}">${c[0]}</td>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const answer = (b, q, A, t) => b.querySelectorAll(`[data-q="${q}"]`).forEach(x => { x.disabled = true; if (+x.dataset.i === A) x.classList.add('right'); else if (x === t) x.classList.add('cd-bad'); });

// ------------------------------------------------------------ cdgre : ce que vaut une ligne « up » sur un GRE statique
W.cdgre = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Tunnel10 entre SIEGE et SECOURS', st: { ka: '0', far: 'ok', key: '1', rt: 'def' },
  goals: ['Sans keepalive, arrête le tunnel d\'en face : SIEGE affiche toujours <b>up</b>.', 'Avec keepalive, même panne : la ligne tombe.', 'Fais tomber la ligne avec un tunnel d\'en face <b>en service</b>, par la clé.', 'Provoque la <b>récursion</b> : la route vers 192.0.2.2 passe par le tunnel.'],
  toggles: [['SIEGE · keepalive 5 3', [['ka', '0', 'absent'], ['ka', '1', 'présent']]], ['SECOURS · Tunnel10', [['far', 'ok', 'en service'], ['far', 'off', 'shutdown']]], ['tunnel key', [['key', '1', '10 et 10'], ['key', '0', '10 et 100']]], ['Route de SIEGE vers 192.0.2.2', [['rt', 'def', 'par défaut, vers l\'opérateur'], ['rt', 'tun', '192.0.2.0/30 par Tunnel10']]]],
  read: st => {
    const L = E.createLab(labOf('ccidmvpn-1')), t = (n, d, k) => `interface tunnel 10\nip address 10.255.10.${n} 255.255.255.252\ntunnel source gi0/0/0\ntunnel destination ${d}\ntunnel key ${k}`;
    conf(L, 'SECOURS', t(2, '198.51.100.2', st.key === '1' ? 10 : 100) + (st.far === 'off' ? '\nshutdown' : '')); conf(L, 'SIEGE', t(1, '192.0.2.2', 10) + (st.ka === '1' ? '\nkeepalive 5 3' : '')); if (st.rt === 'tun') conf(L, 'SIEGE', 'ip route 192.0.2.0 255.255.255.252 tunnel 10'); NS.advance(L, 2e4); NS.compute(L);
    const up = E.api.up(L, 'SIEGE', 'Tu10'), why = (L.c.tun['SIEGE|Tu10'] || {}).why, png = E.api.ping(L, 'SIEGE', '10.255.10.2'), rec = why === 'rec' || !!L.c.rec['SIEGE|Tu10'], line = (E.exec(Object.assign(E.session(L, 'SIEGE'), { mode: 'priv' }), 'show interfaces tunnel 10 | include line').out || '').split('\n').filter(Boolean).slice(0, 2).join('\n');
    return { html: `<pre class="cd-line">SIEGE# show interfaces tunnel 10 | include line\n${esc(line)}</pre>${tbl(['Question', 'Réponse'], [['La ligne est-elle up ?', [up ? 'up' : 'down', up]], ['10.255.10.2 répond-il ?', [png ? 'oui' : 'non', png]], ['Le voyant dit-il vrai ?', [up === png ? 'oui' : 'il ment', up === png]]])}`, goals: [up && !png && st.ka === '0' && st.far === 'off', !up && st.ka === '1' && st.far === 'off' && !rec, !up && st.ka === '1' && st.far === 'ok' && st.key === '0' && !rec, rec], say: rec ? 'La destination du tunnel se trouve derrière le tunnel. IOS le ferme, et le rouvrira : c\'est le clignotement des journaux.' : up && !png ? 'Source up, route vers la destination : IOS n\'en demande pas plus pour afficher <b>up</b>.' : up ? 'Tout va bien : la ligne et le trafic disent la même chose.' : 'La sonde n\'est pas revenue trois fois de suite : la ligne tombe, et toutes les routes qui passaient par elle.' };
  },
  win: 'Un GRE sans keepalive ne connaît que <b>son</b> bout. Une route statique posée dessus reste donc en place alors que l\'autre bout est mort.',
}, solve);

// ------------------------------------------------------------ cdmtu : la pile d'en-têtes, et ce qui reste pour les données
W.cdmtu = (el, o = {}, solve = () => {}) => bench(el, {
  title: 'Un paquet qui sort dans le nuage', st: { enc: 'none', key: '0', fam: '4', mtu: 1476 },
  extra: '<label class="cd-l">ip mtu et ipv6 mtu du tunnel<input class="cd-r" type="range" min="1280" max="1500" step="2" value="1476" data-r="mtu" aria-label="MTU du tunnel"></label>',
  goals: ['GRE nu, sans clé : trouve la plus grande MTU <b>sans fragment</b>.', 'Ajoute la clé et l\'IPsec du cours (GCM, transport) : trouve la nouvelle limite.', 'Passe l\'IPsec en mode <b>tunnel</b> et constate les 20 octets perdus.', 'Avec une MTU de <b>1400</b>, lis le MSS à écrire en <b>IPv6</b>.'],
  toggles: [['IPsec', [['enc', 'none', 'aucun'], ['enc', 'transport', 'GCM, transport'], ['enc', 'tunnel', 'GCM, tunnel']]], ['tunnel key', [['key', '0', 'non'], ['key', '1', 'oui']]], ['Paquet transporté', [['fam', '4', 'IPv4'], ['fam', '6', 'IPv6']]]],
  read: st => {
    const r = { ipsp: { P: { tset: 'T' } }, tset: { T: { enc: 'gcm-256', mode: st.enc } } }, i = { tun: { mode: 'gre', key: st.key === '1' ? 1 : null, prot: st.enc === 'none' ? null : 'P' } }, max = NS.tunMtu(r, i), ov = 1500 - max, over = st.mtu > max, h = st.fam === '6' ? 40 : 20, mss = st.mtu - h - 20, gre = 4 + (st.key === '1' ? 4 : 0), w = n => `style="flex:0 0 ${Math.max(9, n / 3.4)}%"`;
    return { html: `<div class="cd-pile" role="img" aria-label="En-têtes du paquet"><span ${w(20)}>IP<br>20</span>${st.enc !== 'none' ? `<span class="e" ${w(34)}>ESP<br>${ov - 20 - gre - (st.enc === 'tunnel' ? 20 : 0)}</span>` : ''}${st.enc === 'tunnel' ? `<span ${w(20)}>IP<br>20</span>` : ''}<span ${w(gre * 3)}>GRE<br>${gre}</span><span class="d">IPv${st.fam}, ${h} + TCP, 20 + données</span></div><p class="cd-big">${st.mtu} <small>octets de MTU, ${over ? `<b>${st.mtu - max} de trop</b>` : 'cela tient'}</small></p>${tbl(['Mesure', 'Valeur'], [['Place disponible dans 1500 octets', `<code>${max}</code>`], ['Un paquet plein', [over ? 'coupé en deux, ou refusé si DF' : 'passe entier', !over]], [`MSS à écrire en IPv${st.fam}`, `<code>${mss}</code>`]])}`, goals: [st.enc === 'none' && st.key === '0' && st.mtu === max, st.enc === 'transport' && st.key === '1' && st.mtu === max, st.enc === 'tunnel' && st.mtu <= max, st.mtu === 1400 && st.fam === '6'], say: over ? `L'enveloppe prend ${ov} octets : le paquet déborde.` : st.mtu === max ? 'Pile la limite. En production, on garde de la marge.' : `L'enveloppe prend ${ov} octets. Il reste ${max - st.mtu} octets de marge.` };
  },
  win: '1400 laisse de la marge dans tous les cas, d\'où sa popularité. Le MSS suit : <b>1360</b> en IPv4, <b>1340</b> en IPv6, dont l\'en-tête est deux fois plus long.',
}, solve);

// ------------------------------------------------------------ cdbasc : le chronomètre de la bascule. On coupe SIEGE, et on mesure
const bgpN = r => `no router eigrp AURORA\nrouter bgp 65000\n` + (r === 'SIEGE' || r === 'SECOURS' ? `neighbor SITES peer-group\nneighbor SITES remote-as 65000\nbgp listen range 172.16.0.0/24 peer-group SITES\naggregate-address 10.0.0.0 255.0.0.0 summary-only` : `neighbor 172.16.0.1 remote-as 65000\nneighbor 172.16.0.2 remote-as 65000\nnetwork 10.${{ STADE: 11, BOUTIQUE: 12, ENTREPOT: 13 }[r]}.0.0 mask 255.255.255.0`);
W.cdbasc = (el, o = {}, solve = () => {}) => {
  const memo = {};
  return bench(el, {
    title: 'Un nuage, deux hubs. SIEGE perd Internet', st: { w: '1', rto: '0', p: 'eigrp', hh: '15', hs: '15' },
    goals: ['Mesure le réglage d\'hier : <b>207 secondes</b>.', 'Garde un hub en attente, mais raccourcis l\'inscription à 20 s : mesure.', 'Connecte chaque site aux <b>deux</b> hubs : quel protocole décide maintenant ?', 'Hold time de 5 s sur les <b>sites</b> seulement : constate que rien ne change. Puis trouve qui doit l\'annoncer.', 'Remplace EIGRP par BGP, sans toucher à ses minuteries.'],
    toggles: [['Connexion aux hubs', [['w', '1', 'un actif, un en attente'], ['w', '0', 'les deux actifs']]], ['ip nhrp registration timeout', [['rto', '0', 'défaut (600 ÷ 3)'], ['rto', '20', '20 s']]], ['Protocole de routage', [['p', 'eigrp', 'EIGRP'], ['p', 'bgp', 'BGP (hold 180)']]], ['EIGRP, hold time des <b>hubs</b>', [['hh', '15', '15 s'], ['hh', '5', '5 s']]], ['EIGRP, hold time des <b>sites</b>', [['hs', '15', '15 s'], ['hs', '5', '5 s']]]],
    read: st => {
      const key = JSON.stringify(st), m = memo[key] ||= (() => {
        const L = E.createLab(labOf('ccidmvpn-7')), hold = v => `router eigrp AURORA\naddress-family ipv4 unicast autonomous-system 100\naf-interface tunnel 0\nhello-interval ${v === '5' ? 1 : 5}\nhold-time ${v}\nend`;
        for (const r of ['STADE', 'BOUTIQUE', 'ENTREPOT']) { conf(L, r, `interface tunnel 0\n${st.w === '0' ? 'no ip nhrp nhs cluster 0 max-connections\n' : ''}${st.rto === '20' ? 'ip nhrp registration timeout 20\n' : ''}end`); conf(L, r, st.p === 'bgp' ? bgpN(r) : hold(st.hs)); } for (const r of ['SIEGE', 'SECOURS']) conf(L, r, st.p === 'bgp' ? bgpN(r) : hold(st.hh));
        return { t: NS.losses(L, [['CAISSE-11', 'CAISSE-12', 0]], M => { M.R.SIEGE.ifs['Gi0/0/0'].shut = true; })[0], nh: NS.regT(L.R.STADE.ifs.Tu0) + 7 }; })();
      const rt = st.p === 'bgp' ? 180 : +st.hh, t = m.t, bar = (n, v, c = '') => `<div class="${c}"><span>${n}</span><i style="--w:${Math.min(100, 100 * v / 210)}%"></i><b>${v} s</b></div>`;
      return { html: `<div class="cd-tl">${bar('NHRP enterre SIEGE', m.nh)}${bar(`${st.p === 'bgp' ? 'BGP' : 'EIGRP'} l'enterre`, rt)}${bar('Coupure mesurée', t, `tot ${t <= 15 ? 'good' : ''}`)}</div><p class="cd-q">${st.w === '1' ? 'SECOURS n\'est appelé qu\'une fois SIEGE enterré par <b>NHRP</b>. Le protocole de routage attend qu\'il y ait un second voisin.' : 'Le second voisin existe déjà : seul le protocole de <b>routage</b> compte. NHRP finit son travail plus tard, sans gêner.'}</p>`, goals: [t === 207, st.w === '1' && st.rto === '20', st.w === '0' && st.p === 'eigrp', st.w === '0' && st.p === 'eigrp' && t === 5, st.w === '0' && st.p === 'bgp'], say: st.w === '0' && st.p === 'eigrp' && st.hs === '5' && st.hh === '15' ? 'Rien n\'a changé. Un site applique à SIEGE le hold time que <b>SIEGE</b> annonce dans ses Hello.' : `Coupure de ${t} secondes. Le simulateur prend le pire cas : la panne survient juste après un Hello ou une inscription.` };
    },
    win: 'Deux horloges se suivent ou se recouvrent. Un hub <b>en attente</b> les additionne à la détection NHRP ; deux hubs <b>actifs</b> ne laissent que le hold time du routage, celui que le <b>hub</b> annonce.',
  }, solve);
};

// ------------------------------------------------------------ cdlla : quatre adresses link-local, un annuaire
W.cdlla = (el, o = {}, solve = () => {}) => { const seen = [false, false]; return bench(el, {
  title: 'Adresse link-local de Tunnel0', st: { s: '11', e: '13' },
  goals: ['Donne à STADE l\'adresse du <b>hub</b> SECOURS : regarde ses routes.', 'Donne à STADE et à ENTREPOT la <b>même</b> adresse : regarde l\'annuaire de SIEGE.', 'Répare : trois postes joignables, deux prochains sauts pour STADE.'],
  toggles: [['STADE', [['s', '11', 'FE80::11'], ['s', '2', 'FE80::2'], ['s', '13', 'FE80::13']]], ['ENTREPOT', [['e', '13', 'FE80::13'], ['e', '11', 'FE80::11']]]],
  read: st => {
    const L = solved('ccidmvpn-5'); conf(L, 'STADE', `interface tunnel 0\nipv6 address fe80::${st.s} link-local`); conf(L, 'ENTREPOT', `interface tunnel 0\nipv6 address fe80::${st.e} link-local`); cold(L);
    const A = E.api, D = A.table6(L, 'STADE').filter(e => e.code === 'D').map(e => A.n2ip(e.nh)), book = Object.values(L.st.s6.nh['SIEGE|Tu0'] || {}).filter(e => e.reg && /^fe80/.test(e.p)).map(e => [`<code>${A.n2ip(e.p)}</code>`, `<code>${A.n2ip(e.nbma)}</code>`]), P = ['CAISSE-11', 'CAISSE-12', 'SCAN-13'].map(h => [h, A.host6(L, 'SRV-BILLET', h)]), dup = NS.llaOf(L.R.STADE, L.R.STADE.ifs.Tu0) === NS.llaOf(L.R.ENTREPOT, L.R.ENTREPOT.ifs.Tu0);
    return { html: `<h5>SIEGE, annuaire IPv6 (link-local)</h5>${tbl(['Adresse link-local', 'Adresse publique'], book)}<h5 class="cd-h">STADE, vers 2001:db8:a::/48</h5>${tbl(['Prochain saut'], (D.length ? D : ['aucun']).map(x => [`<code>${x}</code>`]))}<h5 class="cd-h">SRV-BILLET appelle</h5>${tbl(['Poste', 'Réponse IPv6'], P.map(([h, y]) => [h, [y ? 'oui' : 'non', y]]))}`, goals: [seen[0] ||= st.s === '2' && D.length < 2, seen[1] ||= dup && book.length < 3, seen[0] && seen[1] && !dup && D.length === 2 && P.every(p => p[1])], say: st.s === '2' ? 'STADE reçoit une route dont le prochain saut est FE80::2… lui-même. Il la jette. SECOURS est inscrit, voisin, et inutile.' : dup ? 'Deux sites, une seule ligne dans l\'annuaire : le dernier inscrit prend la place, et les réponses de l\'autre partent chez lui.' : 'Trois adresses, trois lignes, aucun doute.' };
  },
  win: 'Entre deux réseaux locaux, deux FE80::1 ne se gênent pas. Un nuage DMVPN est <b>un seul</b> lien : l\'adresse link-local y est la clé de l\'annuaire <b>et</b> le prochain saut du routage.',
}, solve); };

// ------------------------------------------------------------ cdpanne : une panne en direct, trois hypothèses
// opts.rounds = [{ p, lab, solved?, prep: [[routeur, commandes]], view: [routeur, commande, filtre?, début?], o: [..], a, w }]
W.cdpanne = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = r.solved === false ? E.createLab(labOf(r.lab)) : solved(r.lab); cold(L); for (const [x, t] of r.prep || []) conf(L, x, t); for (let k = 0; k < 9 && NS.nextDue(L) != null; k++) { NS.advance(L, Math.max(1, NS.nextDue(L))); NS.compute(L); }
  const out = r.view.map(([x, c, re, from]) => { const S = E.session(L, x); S.mode = 'priv'; L.R[x].out.length = 0; let t = E.exec(S, c).out || ''; if (/^debug/.test(c)) t = L.R[x].out.splice(0).map(l => l.replace(/^\*\w+ +\d+ [\d:.]+ */, '')).join('\n'); let l = t.split('\n').filter(z => z.trim()); if (from) l = l.slice(Math.max(0, l.findIndex(z => new RegExp(from).test(z)))); if (re) l = l.filter(z => new RegExp(re).test(z)); return `${x}# ${c}\n${l.join('\n') || '(rien)'}`; }).join('\n\n');
  b.classList.add('cd'); b.dataset.a = r.a; b.innerHTML = `<p class="pickq">${r.p}</p><pre class="cfgx cd-net">${esc(out)}</pre><div class="cd-floors">${r.o.map((t, i) => `<button type="button" data-i="${i}"><b>${'ABCD'[i]}</b><span>${t}</span></button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.e) return; b.dataset.e = 1; b.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('cd-bad'); }); done(+t.dataset.i === r.a, r.w); });
}, solve, o.intro || 'La sortie vient d\'un vrai réseau simulé, où une seule chose a été cassée.');

// ------------------------------------------------------------ cdpath : par où passe le trafic, juste après la panne, puis une fois calmé ?
// opts.rounds = [{ p, lab, prep, cut: [routeur, interface], a, b, v6, warm, w }]
const WAY = ['par SIEGE', 'par SECOURS', 'tout droit', 'nulle part'], wayOf = w => !w.length ? 3 : w.includes('SIEGE') ? 0 : w.includes('SECOURS') ? 1 : 2;
W.cdpath = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const L = cold(solved(r.lab)), A = E.api, f = r.v6 ? 'path6' : 'path', H = (X, a, c) => { const w = A[f](X, a, c); return w && (r.v6 ? A.host6 : A.host)(X, a, c) ? w.split(',') : []; }; for (const [x, t] of r.prep || []) conf(L, x, t);
  if (r.warm) { const S = L.R[L.spec.hosts.find(h => h.n === r.a).r]; play(L, S.name, `ping ${L.spec.hosts.find(h => h.n === r.b)[r.v6 ? 'ip6' : 'ip']} source gi0/0/1`); }
  const cut = M => { M.R[r.cut[0]].ifs[r.cut[1] || 'Gi0/0/0'].shut = true; }, a0 = wayOf(H(A.whatIf(L, cut), r.a, r.b)), a1 = wayOf(H(A.after(L, cut), r.a, r.b)), Q = ['Dans les secondes qui suivent la coupure, le trafic passe…', 'Une fois toutes les minuteries écoulées, il passe…']; let k = 0, ok = true;
  b.classList.add('cd'); b.innerHTML = `<p class="pickq">${r.p}</p>${Q.map((q, j) => `<p class="cd-q">${q}</p><div class="cd-chips s">${WAY.map((x, i) => `<button type="button" class="chip" data-q="${j}" data-i="${i}" ${j ? 'disabled' : ''}>${x}</button>`).join('')}</div>`).join('')}`; b.dataset.k = [a0, a1].join();
  b.addEventListener('click', e => { const t = e.target.closest('[data-q]'); if (!t || +t.dataset.q !== k) return; const c = [a0, a1][k]; ok = ok && +t.dataset.i === c; answer(b, k, c, t); k++; if (k === 1) b.querySelectorAll('[data-q="1"]').forEach(x => { x.disabled = false; }); else done(ok, r.w); });
}, solve, o.intro || 'Deux questions par manche : tout de suite après la coupure, puis une fois le calme revenu.');

// ------------------------------------------------------------ cddesign : le bureau du concepteur
// opts = { docs: [{ t, b }], rounds: [{ q, o: [], a, w }] } ; les documents restent consultables, une décision validée ne se change plus
W.cddesign = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, good = 0; el.innerHTML = `<div class="game cd"><div class="cd-desk"><div class="cd-docs"><div class="cd-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" class="btn ghost sm" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="cd-doc" tabindex="0"></div></div><div class="cd-dec"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const doc = i => { $(el, '.cd-doc').innerHTML = o.docs[i].b; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = R[k]; $(el, '.cd-dec').innerHTML = `<p class="cd-n">Décision ${k + 1} sur ${R.length}</p><p class="pickq">${r.q}</p><div class="cd-floors">${r.o.map((t, i) => `<button type="button" data-i="${i}"><b>${'ABCD'[i]}</b><span>${t}</span></button>`).join('')}</div>`; $(el, '.cd-dec').dataset.a = r.a; fb(el, true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'), t = e.target.closest('[data-i]'), n = e.target.closest('[data-next]'); if (d) return doc(+d.dataset.d); if (n) { k++; return ask(); } if (!t || t.disabled) return;
    const r = R[k], y = +t.dataset.i === r.a; if (y) good++; el.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('right'); else if (x === t) x.classList.add('cd-bad'); });
    if (k + 1 < R.length) { fb(el, y, r.w); $(el, '.cd-dec').insertAdjacentHTML('beforeend', '<button type="button" class="btn" data-next>Décision suivante</button>'); } else { fb(el, y, `${r.w}<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${R.length}.</b>`); solve(); }
  });
  doc(0); ask();
};
})(typeof window !== 'undefined' ? window : globalThis);

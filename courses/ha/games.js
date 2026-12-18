/* Uptime · Haute disponibilité — mini-jeux propres au métier : budget de disponibilité (série et parallèle),
   lecture de la page de statistiques HAProxy, choix d'un algorithme de répartition, élection VRRP pas à pas,
   quorum et clôture d'un cluster. */
(function (G) {
'use strict';
const K = G.GAMEKIT || {};
const esc = K.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c])));
const rounds = K.rounds;
const shuffle = K.shuffle || (a => a.slice());

function choose(b, a, w, done) {
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1;
    const j = +t.dataset.j;
    b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (+x.dataset.j === a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    done(j === a, w);
  });
}
const opt = (j, html) => `<button type="button" class="opt" data-j="${j}">${html}</button>`;
const opts = r => shuffle(r.o.map((t, j) => [t, j])).map(([t, j]) => opt(j, esc(t))).join('');

/* ------------------------------------------------------------------ 1. Budget de disponibilité */
const fmtDown = a => { const m = (1 - a) * 365.25 * 24 * 60; if (m >= 60 * 24) return (m / 60 / 24).toFixed(1).replace('.', ',') + ' j'; if (m >= 60) return `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`; return Math.round(m) + ' min'; };
const pct = a => (a * 100).toFixed(3).replace('.', ',') + ' %';
const CHAIN = [
  { id: 'fai', l: 'Accès Internet (deux opérateurs ?)', a: 0.9990, cost: 9, note: 'Un second lien d’un autre opérateur, arrivé par un autre chemin.' },
  { id: 'fw', l: 'Pare-feu fw01', a: 0.9995, cost: 14, note: 'Cluster actif/passif PAN-OS (HA1/HA2).' },
  { id: 'lb', l: 'Répartiteur', a: 0.9990, cost: 3, note: 'Une seconde VM et keepalived.' },
  { id: 'web', l: 'Frontaux web', a: 0.9950, cost: 2, note: 'Un frontal de plus derrière le répartiteur.' },
  { id: 'db', l: 'Base PostgreSQL', a: 0.9990, cost: 11, note: 'Réplication synchrone et bascule gérée.' },
];
G.GAMES.haNines = (el, o = {}, solve = () => {}) => {
  const target = o.target || 0.9990, budget = o.budget || 20; const dbl = {}; let won = false;
  el.innerHTML = `<div class="ha-game"><p class="ha-g-intro">${esc(o.intro || 'La billetterie traverse cinq maillons en série : si un seul tombe, tout tombe. Double les maillons de ton choix (deux exemplaires en parallèle) pour atteindre la cible, sans dépasser l’enveloppe.')}</p><div class="ha-g-board"></div><div class="ha-g-fb" role="status" aria-live="polite"></div></div>`;
  const board = el.querySelector('.ha-g-board'), fb = el.querySelector('.ha-g-fb');
  const avail = c => dbl[c.id] ? 1 - (1 - c.a) * (1 - c.a) : c.a;
  function draw() {
    const total = CHAIN.reduce((p, c) => p * avail(c), 1); const cost = CHAIN.reduce((s, c) => s + (dbl[c.id] ? c.cost : 0), 0);
    board.innerHTML = `<div class="ha-n-chain">${CHAIN.map(c => `<div class="ha-n-link${dbl[c.id] ? ' ha-on' : ''}"><div class="ha-n-name"><b>${esc(c.l)}</b><small>${esc(c.note)}</small></div><div class="ha-n-val"><span>${pct(avail(c))}</span><small>${fmtDown(avail(c))} d’arrêt / an</small></div><button type="button" class="ha-g-btn" data-c="${c.id}" aria-pressed="${!!dbl[c.id]}">${dbl[c.id] ? 'Retirer le double' : `Doubler (${c.cost} k€/an)`}</button></div>`).join('<div class="ha-n-arrow" aria-hidden="true">→</div>')}</div>
      <div class="ha-n-sum"><div><span>Disponibilité de la chaîne</span><b class="${total >= target ? 'ha-good' : 'ha-badv'}">${pct(total)}</b></div><div><span>Arrêt attendu par an</span><b>${fmtDown(total)}</b></div><div><span>Cible du contrat</span><b>${pct(target)} (${fmtDown(target)})</b></div><div><span>Coût annuel</span><b class="${cost > budget ? 'ha-badv' : ''}">${cost} / ${budget} k€</b></div></div>`;
    if (!won && total >= target && cost <= budget) { won = true; fb.className = 'ha-g-fb ha-g-ok'; fb.innerHTML = `<b>Cible tenue.</b> ${pct(total)} pour ${cost} k€. Remarque où tu as mis l’argent : doubler un maillon déjà très fiable rapporte peu ; doubler le maillon le plus faible rapporte beaucoup. Et ces chiffres supposent des pannes indépendantes : deux frontaux sur le même hôte Proxmox ne sont pas « en parallèle ».`; solve(); }
    else if (!won) { const weak = CHAIN.slice().sort((x, y) => avail(x) - avail(y))[0]; fb.className = 'ha-g-fb'; fb.innerHTML = cost > budget ? `<b>Hors budget.</b> Retire un double moins utile.` : `Maillon le plus faible actuellement : <b>${esc(weak.l)}</b> (${pct(avail(weak))}). Une chaîne en série n’est jamais plus disponible que son maillon le plus faible.`; }
  }
  board.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; dbl[b.dataset.c] = !dbl[b.dataset.c]; draw(); board.querySelector(`[data-c="${b.dataset.c}"]`)?.focus(); });
  draw();
};

/* ------------------------------------------------------------------ 2. La page de statistiques HAProxy */
// Reproduction de la page « stats » de HAProxy 3.0 : un tableau par proxy, colonnes groupées, couleurs d'état.
const ST_CLASS = s => s === 'OPEN' ? 'ha-s-open' : /^UP \d/.test(s) ? 'ha-s-goingdown' : /^UP/.test(s) ? 'ha-s-up' : /^DOWN \d/.test(s) ? 'ha-s-goingup' : s === 'DOWN' ? 'ha-s-down' : s === 'MAINT' ? 'ha-s-maint' : s === 'DRAIN' ? 'ha-s-drain' : s === 'no check' ? 'ha-s-nocheck' : '';
function statsPage(px) {
  const head = `<tr class="ha-sp-h1"><th rowspan="2" class="ha-sp-name"></th><th colspan="3">Queue</th><th colspan="3">Session rate</th><th colspan="6">Sessions</th><th colspan="2">Bytes</th><th colspan="2">Denied</th><th colspan="3">Errors</th><th colspan="2">Warnings</th><th colspan="9">Server</th></tr>
<tr class="ha-sp-h2"><th>Cur</th><th>Max</th><th>Limit</th><th>Cur</th><th>Max</th><th>Limit</th><th>Cur</th><th>Max</th><th>Limit</th><th>Total</th><th>LbTot</th><th>Last</th><th>In</th><th>Out</th><th>Req</th><th>Resp</th><th>Req</th><th>Conn</th><th>Resp</th><th>Retr</th><th>Redis</th><th>Status</th><th>LastChk</th><th>Wght</th><th>Act</th><th>Bck</th><th>Chk</th><th>Dwn</th><th>Dwntme</th><th>Thrtle</th></tr>`;
  const row = r => `<tr class="${r.k === 'f' ? 'ha-sp-front' : r.k === 'b' ? 'ha-sp-back' : ST_CLASS(r.st)}"><td class="ha-sp-name${r.k === 's' ? ' ha-sp-srv' : ''}">${r.k === 'f' ? 'Frontend' : r.k === 'b' ? 'Backend' : esc(r.n)}</td>
<td>${r.k === 'f' ? '' : 0}</td><td>${r.k === 'f' ? '' : 0}</td><td>${r.k === 's' ? '' : ''}</td><td>${r.rate || 0}</td><td>${r.rmax || r.rate || 0}</td><td>${r.k === 'f' ? '' : ''}</td><td>${r.cur}</td><td>${r.max}</td><td>${r.k === 'f' ? '262 119' : r.k === 'b' ? '26 212' : ''}</td><td>${r.tot}</td><td>${r.k === 'f' ? '' : r.tot}</td><td>${r.k === 'f' ? '' : r.last || '0s'}</td><td>${r.bin}</td><td>${r.bout}</td><td>0</td><td>0</td><td>${r.k === 'f' ? 0 : ''}</td><td>${r.k === 'f' ? '' : r.econ || 0}</td><td>${r.k === 'f' ? '' : r.eresp || 0}</td><td>${r.k === 'f' ? '' : 0}</td><td>${r.k === 'f' ? '' : 0}</td><td class="ha-sp-st">${esc(r.st)}</td><td>${r.k === 's' ? esc(r.chk || '') : ''}</td><td>${r.k === 'f' ? '' : r.w}</td><td>${r.k === 'f' ? '' : r.k === 'b' ? r.act : (r.bck ? '-' : 'Y')}</td><td>${r.k === 'f' ? '' : r.k === 'b' ? 0 : (r.bck ? 'Y' : '-')}</td><td>${r.k === 's' ? r.cf || 0 : ''}</td><td>${r.k === 'f' ? '' : r.dw || 0}</td><td>${r.k === 'f' ? '' : r.dt || '0s'}</td><td>${r.k === 's' ? '-' : ''}</td></tr>`;
  return px.map(p => `<table class="ha-sp-tbl"><caption><a>${esc(p.name)}</a></caption><thead>${head}</thead><tbody>${p.rows.map(row).join('')}</tbody></table>`).join('');
}
const LEGEND = `<div class="ha-sp-legend"><table><tr><td class="ha-s-up"></td><td>active UP</td><td class="ha-s-goingdown"></td><td>active UP, going down</td></tr><tr><td class="ha-s-goingup"></td><td>active DOWN, going up</td><td class="ha-s-down"></td><td>active or backup DOWN</td></tr><tr><td class="ha-s-nocheck"></td><td>not checked</td><td class="ha-s-maint"></td><td>active or backup DOWN for maintenance (MAINT)</td></tr><tr><td class="ha-s-drain"></td><td>active or backup SOFT STOPPED for maintenance</td><td></td><td></td></tr></table><p>Note: "NOLB"/"DRAIN" = UP with load-balancing disabled.</p></div>`;
const SRV = (n, st, cur, tot, chk, o = {}) => Object.assign({ k: 's', n, st, cur, max: Math.max(cur, o.max || cur + 9), tot, bin: String(tot * 412), bout: (tot * 19843 / 1e6).toFixed(0) + ' M', chk, w: 1, rate: o.rate == null ? Math.round(cur / 2) : o.rate, last: o.last || '0s' }, o);
const FRONT = (cur, tot, rate) => ({ k: 'f', st: 'OPEN', cur, max: cur + 41, tot, bin: String(tot * 412), bout: (tot * 19843 / 1e6).toFixed(0) + ' M', rate });
const BACK = (st, cur, tot, w, act, o = {}) => Object.assign({ k: 'b', st, cur, max: cur + 30, tot, bin: String(tot * 412), bout: (tot * 19843 / 1e6).toFixed(0) + ' M', w, act, rate: Math.round(cur / 2) }, o);
const STATS_ROUNDS = [
  { p: 'Mercredi, 15 h. Léa signale des erreurs 502 pour « certains clients ». Voici la page de lb01. Quel serveur pose problème ?',
    px: [{ name: 'fe_billetterie', rows: [FRONT(64, 1841327, 41)] }, { name: 'be_web', rows: [SRV('web01', 'UP', 31, 921004, 'L4OK in 0ms'), SRV('web02', 'UP', 33, 920311, 'L4OK in 0ms', { eresp: 0 }), BACK('UP', 64, 1841315, 2, 2)] }],
    o: ['Aucun : les deux serveurs sont UP, le problème est ailleurs', 'Impossible à dire : la sonde TCP ne vérifie que le port, il faut tester /health sur chaque serveur', 'web02, car il a plus de sessions en cours que web01'], a: 1,
    w: 'Les deux lignes sont vertes, mais LastChk dit « L4OK » : la sonde n’a vérifié que l’ouverture du port 80. nginx peut répondre 502 avec une application morte derrière. Seule une sonde HTTP sur une URL qui traverse l’application dira la vérité. 33 sessions contre 31, c’est du bruit.' },
  { p: 'Pendant une maintenance, tu vois ce tableau. Quel serveur peut-on redémarrer tout de suite sans couper personne ?',
    px: [{ name: 'be_web', rows: [SRV('web01', 'UP', 29, 1204411, 'L7OK/200 in 1ms'), SRV('web02', 'DRAIN', 7, 1199870, 'L7OK/200 in 2ms', { rate: 0 }), SRV('web03', 'MAINT', 0, 431002, '', { rate: 0, last: '4m12s' }), BACK('UP', 36, 2835283, 1, 1)] }],
    o: ['web02, puisqu’il est en DRAIN', 'web03 : MAINT et zéro session en cours', 'web01 : il est le seul vraiment UP'], a: 1,
    w: 'DRAIN (bleu) n’accepte plus de nouveaux clients, mais 7 sessions persistantes vivent encore : on attend qu’elles tombent à 0. web03 est en MAINT (brun) avec 0 session : on peut intervenir. web01 porte tout le trafic restant : le toucher maintenant, c’est l’incident.' },
  { p: 'Le backend be_api affiche ceci depuis dix minutes. Que se passe-t-il ?',
    px: [{ name: 'be_api', rows: [SRV('web01', 'UP 2/3', 12, 302114, 'L7TOUT in 2001ms', { cf: 41, dw: 3, dt: '27s' }), SRV('web02', 'DOWN 1/2', 0, 298871, 'L7OK/200 in 3ms', { cf: 38, dw: 4, dt: '1m08s' }), BACK('UP', 12, 600985, 1, 1, { dw: 0 })] }],
    o: ['web01 et web02 oscillent : les sondes échouent par intermittence (délai, charge), il faut chercher la cause commune', 'web02 est définitivement mort et web01 en parfaite santé', 'Les sondes sont trop fréquentes : il suffit de passer inter à 30 s'], a: 0,
    w: '« UP 2/3 » (jaune) : web01 est encore UP mais a déjà raté une sonde sur trois tolérées. « DOWN 1/2 » (orange) : web02 remonte, une sonde réussie sur les deux exigées. Les compteurs Chk et Dwn élevés montrent un battement : sur deux serveurs à la fois, cherche une cause commune (base, réseau, saturation). Espacer les sondes ne soigne rien, cela retarde seulement la détection.' },
  { p: 'Après un rechargement, le frontal stats montre ceci. Ondalis affirme que web03 « tourne ». Qui a raison ?',
    px: [{ name: 'be_web', rows: [SRV('web01', 'UP', 30, 12044, 'L7OK/200 in 1ms'), SRV('web02', 'UP', 31, 12039, 'L7OK/200 in 1ms'), SRV('web03', 'DOWN', 0, 0, 'L4CON in 0ms', { cf: 1, dw: 1, dt: '2m40s', w: 1 }), BACK('UP', 61, 24083, 2, 2)] }],
    o: ['Ondalis : la page n’est mise à jour qu’au prochain rechargement, web03 tourne sûrement', 'Personne : DOWN juste après un rechargement est normal, il faut attendre', 'La page : L4CON signifie « connexion refusée » sur le port sondé, rien n’écoute sur web03:80'], a: 2,
    w: 'L4CON est une erreur de couche 4 : la connexion TCP elle-même est refusée. Le service web de web03 est arrêté, ou écoute sur un autre port ou une autre adresse. Un serveur démarre UP après rechargement et tombe à la première sonde ratée : ici, il est DOWN depuis 2 min 40, ce n’est plus transitoire. Et la page montre l’état en direct : elle n’attend aucun rechargement.' },
];
// Manches supplémentaires : une panne applicative vue par une sonde HTTP, une machine qui ne répond plus, un DRAIN vidé.
STATS_ROUNDS.push(
  { p: 'Le lendemain de la mission, la sonde HTTP est en place. Quelle est la situation de web02 ?',
    px: [{ name: 'be_web', rows: [SRV('web01', 'UP', 58, 1204411, 'L7OK/200 in 1ms'), SRV('web02', 'DOWN', 0, 1199870, 'L7STS/502 in 2ms', { rate: 0, cf: 3, dw: 1, dt: '1m12s' }), BACK('UP', 58, 2404281, 1, 1)] }],
    o: ['web02 répond, mais par une erreur 502 : la sonde HTTP l’a retiré, web01 porte tout le trafic', 'web02 est éteint : la connexion TCP est refusée', 'web02 est simplement trop lent : la sonde a dépassé son délai'], a: 0,
    w: 'L7STS : la sonde de niveau 7 a reçu une réponse, mais avec un mauvais statut (502). nginx tourne, l’application derrière lui non. Une connexion refusée afficherait L4CON ; un délai dépassé, L7TOUT. web02 est rouge et web01 sert tout : il faut réparer, et vérifier que web01 tient la charge.' },
  { p: 'Pendant le match, web01 passe au rouge. Que t’apprend sa colonne LastChk ?',
    px: [{ name: 'be_web', rows: [SRV('web01', 'DOWN', 0, 1204411, 'L4TOUT in 2001ms', { rate: 0, cf: 3, dw: 1, dt: '45s' }), SRV('web02', 'UP', 61, 1199870, 'L7OK/200 in 2ms'), SRV('web03', 'UP', 60, 431002, 'L7OK/200 in 1ms'), BACK('UP', 121, 2835283, 2, 2)] }],
    o: ['L’application de web01 renvoie une erreur 500', 'Rien ne répond, même pas la connexion TCP : machine éteinte, figée ou filtrée', 'web01 a été mis en maintenance par le socket'], a: 1,
    w: 'L4TOUT : la sonde n’a même pas obtenu de connexion TCP dans le délai. Ce n’est pas l’application (ce serait L7STS) ni un port fermé (L4CON, refus immédiat) : la machine ne répond plus du tout, ou un pare-feu avale les paquets. Commence par la console de l’hyperviseur.' },
  { p: 'web02 est en DRAIN depuis trois minutes. Que fais-tu maintenant ?',
    px: [{ name: 'be_web', rows: [SRV('web01', 'UP', 44, 1204411, 'L7OK/200 in 1ms'), SRV('web02', 'DRAIN', 0, 1199870, 'L7OK/200 in 2ms', { rate: 0, last: '41s' }), SRV('web03', 'UP', 43, 431002, 'L7OK/200 in 1ms'), BACK('UP', 87, 2835283, 2, 2)] }],
    o: ['J’attends encore : un serveur en DRAIN doit y rester au moins cinq minutes', 'Ses sessions sont à zéro : je le passe en MAINT, puis j’interviens', 'Je le remets en ready : DRAIN signifie qu’il est réparé'], a: 1,
    w: 'Plus aucune session en cours (Cur = 0) : les derniers clients persistants sont partis. On passe en MAINT, plus de trafic ni de sondes, et on intervient. Il n’y a pas de durée minimale : c’est le compteur de sessions qui décide. DRAIN n’a rien à voir avec une réparation : c’est un état d’attente avant l’intervention.' },
);
// Les manches d'un chapitre ne portent que sur ce qu'il a déjà enseigné.
const STATS_SETS = { c3: [0, 4, 3], c5: [2, 5], c6: [1, 6] };
G.GAMES.haStats = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || (STATS_SETS[o.set] || [0, 1, 2, 3]).map(i => STATS_ROUNDS[i]), (b, r, done) => {
  b.innerHTML = `<div class="rcard ha-g-card"><p class="ha-g-q">${esc(r.p)}</p><div class="ha-sp" role="region" aria-label="Page de statistiques HAProxy simulée" tabindex="0"><div class="ha-sp-top"><h1>HAProxy version 3.0.11-1, released 2025/06/09</h1><h2>Statistics Report for pid 2451 on lb01</h2></div>${statsPage(r.px)}${o.legend === false ? '' : LEGEND}</div><div class="ha-g-opts">${opts(r)}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Lis la couleur et la colonne LastChk avant de conclure.');

/* ------------------------------------------------------------------ 3. Choisir l'algorithme de répartition */
const ALG = { rr: 'roundrobin', lc: 'leastconn', src: 'source', hash: 'uri + hash-type consistent', first: 'first' };
const BAL_ROUNDS = [
  { p: 'Pages HTML de la billetterie : requêtes courtes (20 ms), toutes semblables, persistance déjà assurée par cookie.', a: 'rr', w: 'Des requêtes courtes et homogènes se répartissent très bien en tourniquet. roundrobin est aussi dynamique : on peut changer les poids à chaud et ajouter des serveurs par le socket.' },
  { p: 'Export comptable par l’API : certaines requêtes durent 40 secondes, d’autres 30 ms.', a: 'lc', w: 'Quand les durées varient énormément, compter les requêtes ne suffit plus : leastconn envoie la suivante au serveur qui a le moins de connexions en cours. C’est l’algorithme des sessions longues (API lentes, bases, WebSocket).' },
  { p: 'Un cache d’images devant trois serveurs : il faut que la même URL tombe toujours sur le même serveur, et qu’ajouter un serveur ne vide pas tous les caches.', a: 'hash', w: 'balance uri répartit selon l’URL ; hash-type consistent limite les déplacements quand un serveur arrive ou part : environ 1/n des clés bougent, au lieu de presque toutes avec un modulo simple.' },
  { p: 'Un fournisseur propose de « faire de la persistance » avec balance source pour les supporters qui arrivent par les réseaux mobiles.', a: 'rr', w: 'Piège : derrière le NAT d’un opérateur mobile (CGNAT), des milliers de clients partagent quelques adresses. balance source les colle tous sur le même serveur, et l’adresse change quand le téléphone passe du Wi-Fi à la 4G. Garde roundrobin et une persistance par cookie.' },
  { p: 'Un environnement de démonstration : on veut remplir un serveur avant d’en allumer un second (économie d’énergie, licences au cœur).', a: 'first', w: 'balance first remplit le premier serveur jusqu’à son maxconn, puis passe au suivant. Utile quand on paie à l’instance ; inutile pour répartir une charge de production.' },
];
G.GAMES.haBalance = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || BAL_ROUNDS, (b, r, done) => {
  const keys = shuffle(Object.keys(ALG));
  b.innerHTML = `<div class="rcard ha-g-card"><p class="ha-g-q">${esc(r.p)}</p><div class="ha-g-opts ha-g-row">${keys.map(k => `<button type="button" class="opt" data-k="${k}"><code>balance ${esc(ALG[k])}</code></button>`).join('')}</div><div class="ha-bal" aria-hidden="true"></div></div>`;
  const viz = b.querySelector('.ha-bal');
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-k]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1;
    b.querySelectorAll('[data-k]').forEach(x => { x.disabled = true; if (x.dataset.k === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    const loads = t.dataset.k === 'lc' ? [5, 5, 6] : t.dataset.k === 'rr' ? (r.a === 'lc' ? [14, 2, 3] : [6, 5, 6]) : t.dataset.k === 'src' ? [15, 1, 1] : t.dataset.k === 'first' ? [16, 1, 0] : [7, 5, 5];
    viz.innerHTML = loads.map((v, i) => `<div><span>web0${i + 1}</span><i style="width:${Math.min(100, v * 6)}%"></i><b>${v}</b></div>`).join('') + '<small>Connexions en cours sur chaque serveur avec ton choix (illustration).</small>';
    done(t.dataset.k === r.a, r.w);
  });
}, solve, 'Regarde la durée des requêtes, le besoin d’affinité, et ce qui se passe quand un serveur arrive ou part.');

/* ------------------------------------------------------------------ 4. Élection VRRP pas à pas */
// Deux nœuds keepalived ; chaque manche décrit un événement, l'apprenant désigne qui porte la VIP après.
const VR_ROUNDS = [
  { s: { a: { p: 120, st: 'MASTER' }, b: { p: 100, st: 'BACKUP' } }, cfg: 'lb01 priorité 120, lb02 priorité 100, chk_haproxy weight -30, préemption par défaut.', ev: 'HAProxy s’arrête sur lb01.', o: ['lb01', 'lb02', 'Aucun des deux'], a: 1, w: 'Le script échoue, lb01 tombe à 120 − 30 = 90. lb02 (100) reçoit une annonce plus faible que sa propre priorité et, comme la préemption est active, prend la VIP.' },
  { s: { a: { p: 90, st: 'BACKUP' }, b: { p: 100, st: 'MASTER' } }, cfg: 'Suite : HAProxy redémarre sur lb01, qui repasse à 120. Préemption par défaut.', ev: 'Deux secondes plus tard (rise 2, interval 2).', o: ['lb01', 'lb02', 'Les deux'], a: 0, w: 'lb01 annonce de nouveau 120 et voit le maître à 100 : avec la préemption, il reprend la VIP. Deuxième bascule, deuxième série de connexions coupées : c’est le prix du retour automatique.' },
  { s: { a: { p: 120, st: 'BACKUP' }, b: { p: 100, st: 'MASTER' } }, cfg: 'Mêmes priorités, mais nopreempt sur les deux nœuds (état initial BACKUP). lb02 est maître depuis une panne.', ev: 'lb01 redémarre et annonce 120.', o: ['lb01, car sa priorité est plus haute', 'lb02 reste maître', 'Aucun pendant 3 secondes, puis lb01'], a: 1, w: 'nopreempt : un nœud de priorité supérieure ne vole pas la VIP à un maître vivant. Elle restera sur lb02 jusqu’à sa propre panne, ou jusqu’à une décision humaine (arrêt de keepalived sur lb02 à l’heure choisie).' },
  { s: { a: { p: 120, st: 'MASTER' }, b: { p: 100, st: 'BACKUP' } }, cfg: 'Ondalis ajoute sur lb02 un pare-feu qui ne laisse plus entrer le protocole 112.', ev: 'Trois secondes et demie passent.', o: ['lb01 seul', 'lb02 seul', 'Les deux : double maître'], a: 2, w: 'lb02 n’entend plus d’annonce : au bout de 3 × advert_int + décalage, il se déclare maître. lb01, qui entend toujours lb02, garde son rang puisqu’il est plus prioritaire. Deux nœuds répondent à l’ARP de la VIP : c’est le split-brain.' },
  { s: { a: { p: 120, st: 'MASTER' }, b: { p: 100, st: 'BACKUP' } }, cfg: 'chk_haproxy sans weight (donc weight 0) sur les deux nœuds.', ev: 'HAProxy s’arrête sur lb01.', o: ['lb01 passe en FAULT, lb02 prend la VIP', 'lb01 garde la VIP en priorité 120', 'lb01 passe à priorité 0 et la VIP disparaît'], a: 0, w: 'Avec weight 0, l’échec du script met l’instance en état FAULT : elle libère la VIP et n’annonce plus rien. lb02 devient maître après le délai de détection. C’est plus brutal qu’un poids négatif, mais lisible.' },
];
G.GAMES.haVrrp = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || VR_ROUNDS, (b, r, done) => {
  const node = (n, x, s) => `<g class="ha-v-node ha-v-${s.st.toLowerCase()}"><rect x="${x - 70}" y="40" width="140" height="64" rx="10"/><text x="${x}" y="64" text-anchor="middle" class="ha-v-n">${n}</text><text x="${x}" y="86" text-anchor="middle" class="ha-v-s">${s.st} · prio ${s.p}</text></g>`;
  b.innerHTML = `<div class="rcard ha-g-card"><p class="ha-g-q"><b>Configuration :</b> ${esc(r.cfg)}</p><svg viewBox="0 0 520 150" class="ha-v-svg" role="img" aria-label="État VRRP avant l’événement : lb01 ${r.s.a.st} priorité ${r.s.a.p}, lb02 ${r.s.b.st} priorité ${r.s.b.p}"><line x1="190" y1="72" x2="330" y2="72" class="ha-v-link"/><text x="260" y="62" text-anchor="middle" class="ha-v-t">annonces VRRP</text>${node('lb01', 120, r.s.a)}${node('lb02', 400, r.s.b)}<text x="260" y="136" text-anchor="middle" class="ha-v-t">VIP 10.10.20.90 sur ${r.s.a.st === 'MASTER' ? 'lb01' : 'lb02'}</text></svg><p class="ha-g-q"><b>Événement :</b> ${esc(r.ev)} Qui porte la VIP ensuite ?</p><div class="ha-g-opts">${opts(r)}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Priorité effective = priorité + poids des scripts en échec ; la préemption décide si un meilleur nœud reprend la main.');

/* ------------------------------------------------------------------ 5. Quorum et clôture */
const Q_ROUNDS = [
  { n: 3, parts: [[1, 2], [3]], fence: true, q: 'Le lien de pay03 tombe. Où tourne psp-gw (qui était sur pay03) une minute plus tard ?', o: ['Sur pay01 ou pay02, après clôture de pay03', 'Toujours sur pay03, qui garde ses ressources', 'Nulle part : aucune partition n’a le quorum'], a: 0, w: 'La partition {pay01, pay02} a 2 voix sur 3 : elle a le quorum. Elle clôture pay03 (reboot par l’hyperviseur) pour être certaine qu’il ne sert plus rien, puis démarre psp-gw chez elle. pay03, seul et sans quorum, arrête ses ressources (no-quorum-policy=stop).' },
  { n: 2, parts: [[1], [2]], fence: false, q: 'Cluster à deux nœuds sans arbitre ni clôture. Le lien entre eux est coupé, les deux nœuds vivent.', o: ['Le nœud qui avait la ressource la garde, l’autre attend', 'Les deux peuvent démarrer la ressource : double écriture sur le stockage partagé', 'Corosync choisit automatiquement le nœud d’identifiant le plus faible'], a: 1, w: 'À deux, chacun a 1 voix sur 2 : sans réglage spécial (two_node), personne n’a le quorum. Avec two_node: 1, les deux se croient légitimes. Sans clôture, rien n’empêche les deux de démarrer la ressource : c’est le split-brain avec corruption de données. D’où l’arbitre (corosync-qdevice) ou la clôture obligatoire.' },
  { n: 3, parts: [[1], [2], [3]], fence: true, q: 'Panne du commutateur : les trois nœuds sont isolés les uns des autres.', o: ['Chaque nœud garde ce qu’il avait', 'Le nœud d’identifiant 1 gagne et prend tout', 'Aucune partition n’a le quorum : tout s’arrête'], a: 2, w: 'Aucune partition n’atteint 2 voix : avec no-quorum-policy=stop, chaque nœud arrête ses ressources. C’est voulu : mieux vaut un service arrêté que deux services qui écrivent chacun de leur côté. La disponibilité cède devant la cohérence.' },
  { n: 3, parts: [[1, 2], [3]], fence: false, q: 'Même coupure que la première manche, mais stonith-enabled=false « pour simplifier ».', o: ['Identique : le quorum suffit à protéger les données', 'pay01/pay02 démarrent psp-gw sans savoir si pay03 l’a vraiment arrêté', 'Pacemaker refuse de démarrer quoi que ce soit'], a: 1, w: 'Le quorum dit qui a le droit d’agir, pas ce que fait réellement le nœud perdu. Un pay03 bloqué (disque lent, noyau gelé) peut encore servir ou écrire quand il se réveille. La clôture transforme « je ne l’entends plus » en « il est éteint ». Sans elle, Pacemaker parie.' },
];
G.GAMES.haQuorum = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || Q_ROUNDS, (b, r, done) => {
  const pos = r.n === 3 ? [[110, 70], [260, 70], [410, 70]] : [[150, 70], [370, 70]];
  const grp = r.parts.map((p, gi) => { const xs = p.map(i => pos[i - 1][0]); return `<rect x="${Math.min(...xs) - 62}" y="30" width="${Math.max(...xs) - Math.min(...xs) + 124}" height="84" rx="14" class="ha-q-part"/><text x="${(Math.min(...xs) + Math.max(...xs)) / 2}" y="132" text-anchor="middle" class="ha-v-t">${p.length} voix sur ${r.n}</text>`; }).join('');
  const nodes = pos.map(([x, y], i) => `<g class="ha-q-node"><rect x="${x - 48}" y="${y - 22}" width="96" height="44" rx="9"/><text x="${x}" y="${y + 5}" text-anchor="middle">pay0${i + 1}</text></g>`).join('');
  b.innerHTML = `<div class="rcard ha-g-card"><svg viewBox="0 0 520 145" class="ha-v-svg" role="img" aria-label="${r.parts.map(p => p.map(i => 'pay0' + i).join(' et ')).join(' | ')}">${grp}${nodes}</svg><p class="ha-g-q">${esc(r.q)} <small>${r.fence ? 'Clôture fence_pve active.' : 'Aucune clôture.'}</small></p><div class="ha-g-opts">${opts(r)}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Le quorum dit qui a le droit d’agir ; la clôture garantit que l’autre n’agit plus.');
})(typeof window !== 'undefined' ? window : globalThis);

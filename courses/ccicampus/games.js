/* Uptime — cours CCICAMPUS : mini-jeux propres au cours. Chaque verdict est recalculé par le simulateur (hachage, arbres, UDLD, LACP)
   ou par une formule écrite ici, jamais lu dans une liste figée. */
(function (G) {
'use strict';
const K = G.GAMEKIT, X = G.CCAM, ENG = G.ENGINE, A = X.api, esc = K.esc;
const $ = (r, s) => r.querySelector(s);
// boutons de choix : renvoie l'index choisi, une seule fois
function choices(b, opts, onPick) {
  const box = document.createElement('div'); box.className = 'kc-ch'; box.setAttribute('role', 'group');
  opts.forEach((o, k) => { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn kc-opt'; bt.dataset.k = k; bt.innerHTML = o; bt.addEventListener('click', () => { if (box.dataset.lock) return; box.dataset.lock = 1; box.querySelectorAll('button').forEach(x => { x.disabled = true; }); bt.classList.add('kc-picked'); onPick(k); }); box.appendChild(bt); });
  b.appendChild(box); return box;
}
const mark = (box, good) => box.querySelectorAll('button')[good].classList.add('kc-good');
const seg = (name, label, opts, cur) => `<fieldset class="kc-seg"><legend>${label}</legend>${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${String(v) === String(cur) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</fieldset>`;
let uid = 0;

// ------------------------------------------------------------------ 1. inondation : quatre heures de la vie d'une entrée MAC
// Le routeur renouvelle l'ARP toutes les « arp » secondes ; la réponse rafraîchit l'entrée MAC, qui vit « age » secondes.
G.GAMES.kcFlood = (el, opts = {}, solve = () => {}) => {
  const n = 'kf' + (++uid), S = { age: 300, arp: 14400, tc: 1 }, won = new Set(), T = 14400;
  el.innerHTML = `<div class="kc-g">${seg(n + 'a', 'Vieillissement MAC sur dist2', [[300, '300 s (défaut)'], [1800, '1800 s'], [14400, '14400 s']], S.age)}${seg(n + 'r', 'Cache ARP de Vlan10 sur dist2', [[14400, '4 h (défaut)'], [1200, '1200 s'], [270, '270 s']], S.arp)}${seg(n + 't', 'Ports des postes', [[1, 'sans PortFast : un poste redémarre toutes les 30 min'], [0, 'avec PortFast']], S.tc)}<svg viewBox="0 0 640 96" class="kc-gsvg kc-tl" role="img" aria-label="Quatre heures : en vert, dist2 connaît l'adresse MAC du poste ; en rouge, il inonde le VLAN"></svg><p class="kc-big" aria-live="polite"></p></div><div class="gfb" aria-live="polite"></div>`;
  const draw = () => {
    const step = 30, ok = []; let exp = -1; for (let t = 0; t < T; t += step) { if (t % S.arp < step) exp = t + S.age; if (S.tc && t && t % 1800 < step) exp = t; ok.push(t < exp); }
    const bad = ok.filter(x => !x).length / ok.length; let s = '', k = 0; while (k < ok.length) { let j = k; while (j < ok.length && ok[j] === ok[k]) j++; s += `<rect x="${20 + k / ok.length * 600}" y="26" width="${(j - k) / ok.length * 600 + .4}" height="34" class="${ok[k] ? 'kc-fok' : 'kc-fko'}"/>`; k = j; }
    for (let h = 0; h <= 4; h++) s += `<text x="${20 + h * 150}" y="82" class="kc-ax">${h} h</text>`;
    s += `<text x="20" y="17" class="kc-ax kc-st">dist2 connaît le poste (vert) ou inonde (rouge)</text>`; $(el, 'svg').innerHTML = s;
    $(el, '.kc-big').innerHTML = `Trafic inondé : <b>${Math.round(bad * 100)} %</b> du temps`;
    if (bad === 0) { won.add(S.age >= S.arp && S.age === 14400 ? 'age' : 'arp'); K.fb(el, true, won.size > 1 ? '<b>Les deux familles de solutions sont là.</b> Allonger la mémoire MAC, ou raccourcir celle de l\'ARP : ce qui compte, c\'est que l\'ARP se renouvelle avant que l\'entrée MAC meure. Et que personne ne vide la table entre-temps.' : 'Zéro inondation. Trouve maintenant une <b>autre</b> combinaison, avec l\'autre minuteur.'); if (won.size > 1) solve(); }
    else K.fb(el, false, S.tc && S.age >= S.arp ? 'Les minuteurs sont bons, mais chaque topology change vide la table avant l\'heure. D\'où vient-il ?' : 'L\'entrée MAC meurt bien avant le prochain ARP.');
  };
  el.addEventListener('change', e => { const k = e.target.name.slice(-1); S[k === 'a' ? 'age' : k === 'r' ? 'arp' : 'tc'] = +e.target.value; draw(); }); draw();
};

// ------------------------------------------------------------------ 2. le voyage d'un paquet : entier, fragmenté, refusé ou perdu ?
function voyage(r) { let s = r.s, frag = false; for (const h of r.h) { if (h.t === 3) { if (s > h.m) { if (r.p === 6 || r.df) return 2; s = h.m; frag = true; } } else if (s > h.m) return 3; } return frag ? 1 : 0; }
const VY = [
  { s: 9000, p: 4, df: true, h: [{ t: 2, n: 'acc2', m: 9198 }, { t: 2, n: 'dist1', m: 9198 }, { t: 2, n: 'acc3', m: 1500 }], w: 'acc3 est resté à 1500. Un commutateur ne sait ni fragmenter, ni écrire à l\'expéditeur : la trame est jetée, un compteur monte, personne n\'est prévenu.' },
  { s: 9000, p: 4, df: true, h: [{ t: 2, n: 'acc2', m: 9198 }, { t: 3, n: 'dist1 Vlan10', m: 1500 }, { t: 2, n: 'acc1', m: 1500 }], w: 'Le routeur connaît la limite (<code>ip mtu 1500</code>) et le bit DF lui interdit de fragmenter : il répond « fragmentation nécessaire, 1500 ». La source s\'adapte.' },
  { s: 9000, p: 4, df: false, h: [{ t: 2, n: 'acc2', m: 9198 }, { t: 3, n: 'dist1 Vlan10', m: 1500 }, { t: 2, n: 'acc1', m: 1500 }], w: 'Sans DF, un routeur IPv4 a le droit de découper. Ça passe, au prix du processeur et du réassemblage.' },
  { s: 9000, p: 6, df: false, h: [{ t: 2, n: 'acc2', m: 9198 }, { t: 3, n: 'dist1 Vlan10', m: 1500 }, { t: 2, n: 'acc1', m: 1500 }], w: 'En IPv6, un routeur ne fragmente <b>jamais</b>. Il renvoie un <i>Packet Too Big</i>, et la source refait ses paquets.' },
  { s: 9000, p: 6, df: false, h: [{ t: 2, n: 'acc2', m: 9198 }, { t: 3, n: 'dist1 Vlan10', m: 9198 }, { t: 2, n: 'carte du poste', m: 1500 }], w: 'Personne n\'a dit au routeur que le VLAN 10 est à 1500 : sa MTU a suivi <code>system mtu 9198</code>. Il transmet, et la carte du poste jette. Le « jumbo partout » vient de créer un trou noir.' },
  { s: 1500, p: 4, df: true, h: [{ t: 2, n: 'trunk 802.1Q', m: 1500 }, { t: 3, n: 'dist1 Vlan10', m: 1500 }], w: 'La MTU compte ce que la trame <b>transporte</b>. L\'étiquette de 4 octets n\'entre pas dans le calcul : un trunk à 1500 accepte un paquet de 1500.' },
];
G.GAMES.kcVoyage = (el, opts = {}, solve = () => {}) => K.rounds(el, VY, (b, r, done) => {
  const v = voyage(r); b.innerHTML = `<div class="kc-g"><p>Un paquet <b>IPv${r.p}</b> de <b>${r.s} octets</b>${r.p === 4 ? (r.df ? ', bit <b>DF</b> posé' : ', bit DF absent') : ''} traverse ce chemin :</p><div class="kc-flow">${r.h.map(h => `<span class="kc-box${h.t === 3 ? ' kc-l3' : ''}"><b>${esc(h.n)}</b><br><small>${h.t === 3 ? 'routeur, MTU IP' : 'couche 2, MTU'} ${h.m}</small></span>`).join('<span class="kc-arw" aria-hidden="true">→</span>')}</div></div>`;
  const box = choices($(b, '.kc-g'), ['Il arrive entier', 'Il arrive, fragmenté en route', 'Il est refusé, et la source est prévenue', 'Il disparaît, sans un mot'], k => { mark(box, v); done(k === v, r.w); });
}, solve, 'À chaque étape : la limite est-elle dépassée ? Et si oui, celui qui la constate est-il un routeur ou un commutateur ?');

// ------------------------------------------------------------------ 3. quelle sentinelle voit quelle panne ? Le simulateur tranche.
const TR = 'switchport mode trunk\nswitchport nonegotiate', TWO = l => `vtp mode transparent\nvlan 10\ninterface range ${l}\n${TR}`;
function essai(f) { // triangle dist1 (racine), dist2, acc1 ; la panne touche acc1 Te1/1/2 (alternate) ou Te1/1/1 (root)
  const run = (x, y) => { const net = { devs: ['dist1', 'dist2', 'acc1'], links: [['dist1', 'Te1/1/8', 'dist2', 'Te1/1/8'], ['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['dist2', 'Te1/1/1', 'acc1', 'Te1/1/2']], loss: f.loss, cfg: { dist1: `hostname dist1\n${TWO('te1/1/1,te1/1/8')}\n${x || ''}\nexit\nspanning-tree vlan 10 priority 24576`, dist2: `hostname dist2\n${TWO('te1/1/1,te1/1/8')}\n${x || ''}\nexit\nspanning-tree vlan 10 priority 28672`, acc1: `hostname acc1\n${TWO('te1/1/1 - 2')}\n${x || ''}\nexit\n${y || ''}` } }; if (f.pvst) for (const d of net.devs) net.cfg[d] += '\nspanning-tree mode pvst'; return X.createLab({ id: 'essai', net }); };
  const U = run('udld port aggressive'), Lg = run('', 'spanning-tree loopguard default'), N = run('');
  const ports = [['acc1', 'Te1/1/1'], ['acc1', 'Te1/1/2'], ['dist1', 'Te1/1/1'], ['dist2', 'Te1/1/1']];
  return [ports.some(([d, i]) => A.err(U, d, i) === 'udld'), ports.some(([d, i]) => A.inc(Lg, d, i) === 'LOOP'), ports.some(([d, i]) => { const r = A.role(N, d, i, 10); return r && r.disp; })];
}
const SENT = ['UDLD agressif, aux deux bouts', 'Loop guard sur acc1', 'Dispute, intégré à Rapid PVST+'];
const PAN = [
  { t: 'Le brin <b>dist2 → acc1</b> ne transmet plus. acc1 <code>Te1/1/2</code> était <b>alternate</b> : il n\'entend plus les BPDU.', loss: [['dist2', 'Te1/1/1']], w: 'C\'est le cas d\'école. acc1 croit être seul et ouvre son port. Les trois réagissent, chacun à sa façon : UDLD coupe le lien, loop guard bloque le port d\'acc1, dispute bloque celui de dist2, qui entend un voisin « désigné » moins bon que lui.' },
  { t: 'Le brin <b>acc1 → dist1</b> ne transmet plus. acc1 <code>Te1/1/1</code> est son port <b>racine</b> et entend toujours les BPDU.', loss: [['acc1', 'Te1/1/1']], w: 'Les BPDU descendent de la racine : elles arrivent. L\'arbre est donc parfait, et les trames qui <b>montent</b> disparaissent. Loop guard et dispute n\'écoutent que des BPDU. Seul UDLD vérifie les deux sens.' },
  { t: 'Le brin <b>dist2 → acc1</b> ne transmet plus, comme au premier cas, mais les trois commutateurs sont en <b>PVST+</b> d\'origine.', loss: [['dist2', 'Te1/1/1']], pvst: true, w: 'Dispute lit le rôle et l\'état du voisin dans la BPDU. Seules les BPDU de RSTP et de MST les portent : en PVST+, dist2 ne peut rien déduire. Sans UDLD ni loop guard, la boucle est ouverte.' },
];
G.GAMES.kcSentinelle = (el, opts = {}, solve = () => {}) => K.rounds(el, PAN, (b, r, done) => {
  const truth = essai(r); b.innerHTML = `<div class="kc-g"><p>${r.t}</p><p>Coche <b>toutes</b> les protections qui réagiraient. Il peut n'y en avoir qu'une.</p><div class="kc-asks">${SENT.map((s, k) => `<label class="kc-ck"><input type="checkbox" data-k="${k}"> <span>${s}</span></label>`).join('')}</div><div class="kc-row"><button type="button" class="btn kc-ok">Valider</button></div></div>`;
  $(b, '.kc-ok').addEventListener('click', e => { if (b.dataset.lock) return; b.dataset.lock = 1; e.target.disabled = true; let good = true; b.querySelectorAll('input').forEach((x, k) => { x.disabled = true; if (x.checked !== truth[k]) good = false; x.closest('label').classList.add(truth[k] ? 'kc-yes' : 'kc-no'); }); done(good, r.w); });
}, solve, 'dist1 est racine, dist2 la secourt, acc1 est relié aux deux. Une question suffit : cette sentinelle écoute-t-elle le sens qui est mort ?');

// ------------------------------------------------------------------ 4. hachage : choisir ce qui varie
const FL = (src, dst, sm, dm, sp, dp, mb) => ({ src, dst, mb, si: +src.split('.')[3], di: +dst.split('.')[3], sm, dm, sp, dp });
const HA = [
  { t: 'dist1 <b>route</b> depuis nas01 vers quatre postes d\'acc1. Lien : deux membres de 1 Gbit/s.', cap: 1000, n: 2, f: [21, 22, 23, 24].map((x, k) => FL('10.80.60.10', '10.80.10.' + x, 0x4a, x + 12, 445, 50112 + 32 * k, 300)), w: 'Une trame routée porte la MAC du routeur : <code>src-mac</code>, le défaut, donne toujours le même membre. La destination, elle, varie.' },
  { t: 'Une <b>seule</b> machine sauvegarde vers <b>un seul</b> serveur, avec quatre sessions TCP parallèles.', cap: 1000, n: 2, f: [0, 1, 2, 3].map(k => FL('10.80.60.10', '10.80.60.20', 0x10, 0x20, 51000 + k, 445, 400)), w: 'Mêmes adresses partout : seuls les ports TCP diffèrent. Il faut un mode qui les lit.' },
  { t: 'acc1 envoie vers dist1 le trafic de quatre postes, tous vers la même passerelle et le même serveur.', cap: 1000, n: 2, f: [21, 22, 23, 24].map((x, k) => FL('10.80.10.' + x, '10.80.60.10', x + 12, 0x4a, 50113 + 32 * k, 445, 250)), w: 'Dans ce sens, c\'est la <b>source</b> qui varie. Le même réglage n\'est pas bon aux deux bouts, et rien n\'oblige à ce qu\'il soit identique.' },
];
const LBO = ['src-mac', 'dst-mac', 'src-ip', 'dst-ip', 'src-dst-ip', 'src-dst-mixed-ip-port'];
G.GAMES.kcHash = (el, opts = {}, solve = () => {}) => K.rounds(el, HA, (b, r, done) => {
  const n = 'kh' + (++uid); let tries = 0;
  b.innerHTML = `<div class="kc-g"><p>${r.t}</p><div class="kc-scroll"><table class="kc-tab"><thead><tr><th>Flux</th><th>MAC source</th><th>MAC dest.</th><th>Ports</th><th>Mbit/s</th></tr></thead><tbody>${r.f.map(f => `<tr><td>${f.src} → ${f.dst}</td><td>…${f.sm.toString(16)}</td><td>…${f.dm.toString(16)}</td><td>${f.sp} → ${f.dp}</td><td>${f.mb}</td></tr>`).join('')}</tbody></table></div>${seg(n, 'port-channel load-balance', LBO.map(x => [x, x]), 'src-mac')}<div class="kc-bars"></div><div class="kc-row"><button type="button" class="btn kc-ok">Garder ce réglage</button></div></div>`;
  const get = lb => { const a = Array(r.n).fill(0); r.f.forEach(f => { a[X.hashIdx(lb, f, r.n)] += f.mb; }); return a; };
  const draw = lb => { $(b, '.kc-bars').innerHTML = get(lb).map((x, k) => `<div class="kc-bar"><span>Membre ${k + 1}</span><i><i class="${x > r.cap ? 'kc-over' : ''}" style="width:${Math.min(100, x / r.cap * 100)}%"></i></i><b>${x} Mbit/s${x > r.cap ? ', saturé' : ''}</b></div>`).join(''); };
  b.addEventListener('change', e => { if (e.target.name === n && !b.dataset.lock) { tries++; draw(e.target.value); } }); draw('src-mac');
  $(b, '.kc-ok').addEventListener('click', e => { if (b.dataset.lock) return; b.dataset.lock = 1; e.target.disabled = true; const lb = $(b, `input[name=${n}]:checked`).value, m = Math.max(...get(lb)), best = Math.min(...LBO.map(x => Math.max(...get(x)))); b.querySelectorAll('input').forEach(x => { x.disabled = true; }); done(m === best, `${m === best ? 'Réparti au mieux.' : 'Un autre réglage répartit mieux.'} ${r.w}`); });
}, solve, 'Essaie les réglages, regarde les barres, puis garde celui qui répartit le mieux. Le hachage du simulateur est simplifié ; celui de l\'ASIC est différent, le raisonnement est le même.');

// ------------------------------------------------------------------ 5. lecture de sortie : cliquer la ligne qui trahit le défaut
// opts.rounds : [{ p: question, out: 'texte' ou [lignes], a: index (ou liste d'index), w: explication }]
G.GAMES.kcLire = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds, (b, r, done) => {
  const good = [].concat(r.a), out = Array.isArray(r.out) ? r.out : r.out.split('\n');
  b.innerHTML = `<div class="kc-g"><p>${r.p}</p><div class="kc-out" role="group" aria-label="Sortie de commande : choisis une ligne">${out.map((l, k) => l.trim() ? `<button type="button" class="kc-ln" data-k="${k}"><code>${esc(l)}</code></button>` : '<span class="kc-ln kc-void"> </span>').join('')}</div></div>`;
  const box = $(b, '.kc-out');
  box.addEventListener('click', e => {
    const t = e.target.closest('button.kc-ln'); if (!t || box.dataset.lock) return; box.dataset.lock = 1; const k = +t.dataset.k;
    box.querySelectorAll('button').forEach(x => { x.disabled = true; if (good.includes(+x.dataset.k)) x.classList.add('kc-good'); }); if (!good.includes(k)) t.classList.add('kc-picked');
    done(good.includes(k), r.w);
  });
}, solve, opts.intro || 'Clique la ligne qui répond à la question. À l\'examen comme en astreinte, tout est dans la sortie.');


// ------------------------------------------------------------------ 6. minuteurs : diamètre et temps de reprise en PVST+
G.GAMES.kcTimers = (el, opts = {}, solve = () => {}) => {
  let D = 7, h = 2; el.innerHTML = `<div class="kc-g"><p>Un arbre <b>PVST+</b> d'origine. Le chemin le plus long entre deux postes traverse <b>4 commutateurs</b>. Règle le diamètre pour que la reprise la plus lente passe <b>sous 35 secondes</b>, sans mentir sur la taille du réseau.</p><div class="kc-rng"><label>diameter<input type="range" min="2" max="7" value="7" aria-label="Diamètre"></label><output>7</output></div><pre class="kc-log kc-neutral"></pre><table class="kc-tab"><tbody></tbody></table></div><div class="gfb" aria-live="polite"></div>`;
  const draw = () => {
    const m = 4 * h + 2 * D - 2, f = Math.ceil((4 * h + 3 * D) / 2), dir = 2 * f, ind = m + 2 * f; $(el, 'output').textContent = D; $(el, 'pre').textContent = `dist1(config)# spanning-tree vlan 70 root primary diameter ${D}`;
    $(el, 'tbody').innerHTML = [['Max Age', m + ' s'], ['Forward Delay', f + ' s'], ['Panne directe : listening + learning', dir + ' s'], ['Panne indirecte : Max Age d\'abord', ind + ' s']].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('');
    if (D < 4) K.fb(el, false, 'Plus rapide, mais faux : une BPDU légitime venue du quatrième commutateur peut être jugée trop vieille, et l\'arbre se met à osciller.'); else if (ind < 35) { K.fb(el, true, `<b>${ind} secondes au pire, au lieu de 50.</b> Le mot-clé <code>diameter</code> ne fait que calculer des minuteurs cohérents entre eux. Et tout l'arbre suit ceux de la racine : règle aussi la racine de secours. En Rapid PVST+, tu n'attendrais rien de tout cela.`); solve(); } else K.fb(el, false, 'Le défaut suppose 7 commutateurs : 50 secondes au pire.');
  };
  $(el, 'input').addEventListener('input', e => { D = +e.target.value; draw(); }); draw();
};

// ------------------------------------------------------------------ 7. bureau du concepteur : documents consultables, décisions sans retour
// opts = { docs: [{ t, b }], rounds: [{ q, o: [], a, w }] }
G.GAMES.kcDossier = (el, o = {}, solve = () => {}) => {
  const Q = o.rounds; let k = 0, good = 0; el.innerHTML = `<div class="kc-g"><div class="kc-desk"><div class="kc-docs"><div class="kc-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" class="btn ghost sm" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="kc-doc" tabindex="0"></div></div><div class="kc-dec"></div></div></div><div class="gfb" aria-live="polite"></div>`;
  const doc = i => { $(el, '.kc-doc').innerHTML = o.docs[i].b; $(el, '.kc-doc').scrollTop = 0; el.querySelectorAll('[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('kc-on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = Q[k], d = $(el, '.kc-dec'); d.innerHTML = `<p class="kc-steps">Décision ${k + 1} sur ${Q.length}</p><p><b>${r.q}</b></p>`; const box = choices(d, r.o, i => { const y = i === r.a; if (y) good++; mark(box, r.a); const end = k + 1 === Q.length; K.fb(el, y, r.w + (end ? `<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${Q.length}.</b>` : '')); if (end) { solve(); return; } const n = document.createElement('button'); n.type = 'button'; n.className = 'btn'; n.dataset.next = 1; n.textContent = 'Décision suivante'; n.addEventListener('click', () => { k++; ask(); }); d.appendChild(n); }); K.fb(el, true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) doc(+d.dataset.d); }); doc(0); ask();
};

// ------------------------------------------------------------------ 8. terminal guidé, branché sur le vrai simulateur
// Chaque scène crée une petite topologie ; une étape est validée par l'état du réseau ou par la commande tapée.
const VLS = 'vlan 10\n name FORMATION\nvlan 40\n name VOIX\nvlan 60\n name STOCKAGE\nvlan 99\n name GESTION\nvlan 999\n name NATIF';
const HD = (n, x) => `hostname ${n}\nvtp domain AURORA\nvtp mode transparent\n${VLS}\nexit\n${x}`;
const TK = (i, x = '') => `interface ${i}\n switchport trunk native vlan 999\n switchport trunk allowed vlan 10,40,60,99\n switchport mode trunk\n switchport nonegotiate${x}`;
const AC = (i, v, x = '') => `interface ${i}\n switchport access vlan ${v}\n switchport mode access${x}`;
const SV = (v, k) => `interface Vlan${v}\n ip address 10.80.${v}.${k} 255.255.255.0\n ipv6 address 2001:db8:80:${v}::${k}/64\n no shutdown`;
const word = (a, b) => b.toLowerCase().startsWith(a.toLowerCase()) || (X.normIf(a) && X.normIf(a) === X.normIf(b));
const did = (S, want) => { const t = S.last.trim().split(/\s+/), w = want.split(' '); if (/^do$/i.test(t[0])) t.shift(); const c = t.indexOf('|'); const u = c > 0 ? t.slice(0, c) : t; return S.good && u.length === w.length && u.every((x, i) => word(x, w[i])); };
const P = (L, d, i) => L.D[d].ifs[i];
const PAIR = (a, b, ports) => ({ devs: ['dist1', 'dist2'], links: ports.map(k => ['dist1', 'Te1/1/' + k, 'dist2', 'Te1/1/' + k]), cfg: { dist1: HD('dist1', a), dist2: HD('dist2', b) } });
const SCENES = {
  mac: { dev: 'acc1', net: { devs: ['dist1', 'acc1', 'pc-form01', 'pc-form02'], links: [['dist1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0'], ['acc1', 'Gi1/0/2', 'pc-form02', 'eth0']], cfg: { dist1: HD('dist1', `ip routing\n${SV(10, 1)}\n${TK('Te1/1/1')}`), acc1: HD('acc1', `${TK('Te1/1/1')}\n${AC('range Gi1/0/1 - 2', 10)}`) } }, steps: [
    { t: 'Qui acc1 a-t-il appris dans le VLAN 10 ? N\'affiche que les entrées dynamiques de ce VLAN.', h: 'show mac address-table dynamic vlan 10', ok: (L, S) => did(S, 'show mac address-table dynamic vlan 10') },
    { t: 'Combien de temps une entrée survit-elle sans nouvelle trame ?', h: 'show mac address-table aging-time', ok: (L, S) => did(S, 'show mac address-table aging-time') },
    { t: 'Allonge cette durée à <b>4 heures</b> (14400 s), pour le VLAN 10 <b>seulement</b>.', h: 'configure terminal, puis mac address-table aging-time 14400 vlan 10', ok: L => L.D.acc1.agingV[10] === 14400 && L.D.acc1.aging === 300 },
    { t: 'Relis les deux valeurs : la globale n\'a pas bougé.', h: 'do show mac address-table aging-time', ok: (L, S) => did(S, 'show mac address-table aging-time') },
    { t: 'Dernier réflexe : retrouver le port d\'<b>une</b> adresse. Cherche <code>bc24.1180.0c22</code>.', h: 'do show mac address-table address bc24.1180.0c22', ok: (L, S) => did(S, 'show mac address-table address bc24.1180.0c22') }] },
  voix: { dev: 'acc1', net: { devs: ['acc1', 'tel-form01', 'pc-form01'], links: [['acc1', 'Gi1/0/1', 'tel-form01', 'sw'], ['tel-form01', 'pc', 'pc-form01', 'eth0']], cfg: { acc1: HD('acc1', AC('Gi1/0/1', 10)) } }, steps: [
    { t: 'Un téléphone est branché sur <code>Gi1/0/1</code>, un poste derrière lui. Où est-il ? Regarde ses adresses MAC sur ce port.', h: 'show mac address-table interface gi1/0/1', ok: (L, S) => did(S, 'show mac address-table interface gi1/0/1') },
    { t: 'Les deux sont dans le VLAN 10. Donne au port un VLAN voix : le <b>40</b>.', h: 'configure terminal, interface gi1/0/1, switchport voice vlan 40', ok: L => P(L, 'acc1', 'Gi1/0/1').voice === 40 },
    { t: 'Le port est toujours un port d\'<b>accès</b>, avec deux VLAN. Vérifie-le.', h: 'do show interfaces gi1/0/1 switchport', ok: (L, S) => did(S, 'show interfaces gi1/0/1 switchport') },
    { t: 'Maintenant, coupe CDP sur ce port, comme le demanderait un audit.', h: 'no cdp enable', ok: L => !P(L, 'acc1', 'Gi1/0/1').cdp },
    { t: 'Le téléphone n\'apprend plus rien : il est retombé dans le 10. Relis les adresses du port.', h: 'do show mac address-table interface gi1/0/1', ok: (L, S) => did(S, 'show mac address-table interface gi1/0/1') },
    { t: 'Rends-lui la parole par l\'autre protocole, coupé par défaut, en configuration globale.', h: 'lldp run', ok: L => L.D.acc1.lldp && A.phone(L, 'tel-form01') === 40 },
    { t: 'Preuve : lis ce que LLDP-MED annonce au téléphone, ligne <code>Network Policy(Voice)</code>.', h: 'do show lldp neighbors gi1/0/1 detail', ok: (L, S) => did(S, 'show lldp neighbors detail') || did(S, 'show lldp neighbors gi1/0/1 detail') }] },
  mtu: { dev: 'dist1', net: { devs: ['dist1', 'acc2', 'nas01', 'pc-form01'], links: [['dist1', 'Te1/1/2', 'acc2', 'Te1/1/1'], ['acc2', 'Te1/1/5', 'nas01', 'eth0'], ['acc2', 'Gi1/0/1', 'pc-form01', 'eth0']], cfg: { dist1: HD('dist1', `ip routing\nipv6 unicast-routing\n${SV(10, 1)}\n${SV(60, 1)}\n${TK('Te1/1/2')}`), acc2: HD('acc2', `system mtu 9198\n${TK('Te1/1/1')}\n${AC('Te1/1/5', 60)}\n${AC('Gi1/0/1', 10)}`) } }, steps: [
    { t: 'nas01 parle en 9000 octets. Demande-lui un écho de cette taille, sans autoriser la fragmentation.', h: 'ping 10.80.60.10 size 9000 df-bit', ok: (L, S) => /size 9000/i.test(S.last) && /\.\.\.\.\./.test(S.out) },
    { t: 'Silence. Quelle MTU ce commutateur applique-t-il ?', h: 'show system mtu', ok: (L, S) => did(S, 'show system mtu') },
    { t: 'Monte-la au maximum d\'un Catalyst 9300 : <b>9198</b>.', h: 'configure terminal, puis system mtu 9198', ok: L => L.D.dist1.mtu === 9198 },
    { t: 'Refais le ping de 9000 octets, sans quitter la configuration.', h: 'do ping 10.80.60.10 size 9000 df-bit', ok: (L, S) => /size 9000/i.test(S.last) && /!!!/.test(S.out) },
    { t: 'Attention à l\'effet de bord : <code>Vlan10</code>, celui des postes à 1500, se croit maintenant à 9198. Corrige sa MTU <b>IPv4</b>.', h: 'interface vlan 10, puis ip mtu 1500', ok: L => P(L, 'dist1', 'Vl10').ipmtu === 1500 },
    { t: 'Et l\'autre moitié du réseau ?', h: 'ipv6 mtu 1500', ok: L => P(L, 'dist1', 'Vl10').ip6mtu === 1500 }] },
  udld: { dev: 'dist1', net: Object.assign(PAIR(TK('range Te1/1/7 - 8'), TK('range Te1/1/7 - 8') + '\nexit\nudld aggressive\nspanning-tree vlan 10,40,60,99 priority 24576', [7, 8]), { loss: [['dist1', 'Te1/1/7']] }), steps: [
    { t: 'Deux fibres vers dist2, la racine. Le spanning tree est-il content ?', h: 'show spanning-tree vlan 10', ok: (L, S) => did(S, 'show spanning-tree vlan 10') },
    { t: 'Un port Root, un port Altn : rien à signaler. Et UDLD, sur Te1/1/7 ?', h: 'show udld te1/1/7', ok: (L, S) => did(S, 'show udld te1/1/7') },
    { t: 'Désactivé chez toi, alors que dist2 l\'a en mode agressif : il parle seul. Active-le sur toutes tes fibres, en mode agressif.', h: 'configure terminal, puis udld aggressive', ok: L => L.D.dist1.udld === 'aggressive' },
    { t: 'Le journal vient de parler. Lis la cause exacte de la coupure.', h: 'do show interfaces status err-disabled', ok: (L, S) => did(S, 'show interfaces status err-disabled') },
    { t: 'L\'autre fibre est-elle saine, <b>dans les deux sens</b> ?', h: 'do show udld neighbors', ok: (L, S) => did(S, 'show udld neighbors') },
    { t: 'Imagine que le câbleur vient de passer. Une commande relance tous les ports coupés par UDLD, en mode privilégié.', h: 'do udld reset', ok: (L, S) => did(S, 'udld reset') },
    { t: 'La fibre est toujours malade : UDLD l\'a recoupée aussitôt. C\'est ce qu\'on lui demande. Protège aussi le commutateur contre un silence des BPDU, sur tous ses ports.', h: 'spanning-tree loopguard default', ok: L => L.D.dist1.stp.lgDef }] },
  l3: { dev: 'dist1', net: { devs: ['dist1', 'coeur1'], links: [['dist1', 'Te1/1/7', 'coeur1', 'Te1/1/7'], ['dist1', 'Te1/1/8', 'coeur1', 'Te1/1/8']], cfg: { dist1: HD('dist1', 'ip routing\nipv6 unicast-routing\ninterface Port-channel10\n description ancien lien'), coeur1: HD('coeur1', 'ip routing\nipv6 unicast-routing\ninterface Port-channel10\n no switchport\n ip address 10.80.254.1 255.255.255.252\n ipv6 address 2001:db8:80:254::1/64\ninterface range Te1/1/7 - 8\n no switchport\n channel-group 10 mode passive') } }, steps: [
    { t: 'coeur1 attend un agrégat routé. Commence par passer <code>te1/1/7</code> et <code>te1/1/8</code> en couche 3.', h: 'configure terminal, interface range te1/1/7 - 8, no switchport', ok: L => !P(L, 'dist1', 'Te1/1/7').sw && !P(L, 'dist1', 'Te1/1/8').sw },
    { t: 'Mets-les dans le groupe 10, LACP actif. Lis la réponse.', h: 'channel-group 10 mode active', ok: (L, S) => /L2 and port-channel is L3/.test(S.out) },
    { t: '<code>Port-channel10</code> existait déjà, en couche 2. Supprime cette interface.', h: 'no interface port-channel 10', ok: L => !P(L, 'dist1', 'Po10') },
    { t: 'Recommence l\'ajout sur les deux ports.', h: 'interface range te1/1/7 - 8, puis channel-group 10 mode active', ok: L => { const s = A.po(L, 'dist1', 'Po10'); return !!s && Object.values(s.mem).every(x => x === 'P'); } },
    { t: 'L\'adresse se pose sur l\'agrégat, jamais sur un membre : <code>10.80.254.2/30</code>.', h: 'interface port-channel 10, puis ip address 10.80.254.2 255.255.255.252', ok: L => P(L, 'dist1', 'Po10').ip === X.ip2n('10.80.254.2') },
    { t: 'Même chose en IPv6 : <code>2001:db8:80:254::2/64</code>.', h: 'ipv6 address 2001:db8:80:254::2/64', ok: L => A.ping(L, 'dist1', '2001:db8:80:254::1') },
    { t: 'Vérifie : <code>Po10(RU)</code>, R pour routé, U pour en service.', h: 'do show etherchannel summary', ok: (L, S) => did(S, 'show etherchannel summary') },
    { t: 'Un agrégat routé participe-t-il au spanning tree ? Pose la question.', h: 'do show spanning-tree interface po10', ok: (L, S) => did(S, 'show spanning-tree interface po10') }] },
  arbre: { dev: 'dist1', net: PAIR(TK('range Te1/1/7 - 8'), TK('range Te1/1/7 - 8') + '\nexit\nspanning-tree vlan 10,40,60,99 priority 24576', [7, 8]), steps: [
    { t: 'dist2 est racine de tout. Prends les VLAN 10 et 40 avec la macro, pour un réseau de <b>4</b> commutateurs de diamètre.', h: 'configure terminal, puis spanning-tree vlan 10,40 root primary diameter 4', ok: L => A.rootOf(L, 'dist2', 10) === 'dist1' && A.tm(L, 'dist2', 10).f === 10 },
    { t: 'Quelle priorité la macro a-t-elle écrite, et quels minuteurs ? Filtre la configuration.', h: 'do show running-config | include spanning-tree vlan', ok: (L, S) => did(S, 'show running-config') && /\|/.test(S.last) },
    { t: 'La macro a calculé une fois, puis s\'est effacée. Vérifie que les minuteurs suivent bien la racine, VLAN par VLAN.', h: 'do show spanning-tree root', ok: (L, S) => did(S, 'show spanning-tree root') },
    { t: 'Pour le VLAN 60, dist2 reste racine et tu passes par Te1/1/7. Fais passer ce VLAN par Te1/1/8, avec un réglage <b>chez toi</b> : un coût de 5000 sur Te1/1/7.', h: 'interface te1/1/7, puis spanning-tree vlan 60 cost 5000', ok: L => A.role(L, 'dist1', 'Te1/1/8', 60).role === 'Root' },
    { t: 'Pour le VLAN 10, c\'est dist2 qui choisit son port racine, et toi qui <b>émets</b>. Amène-le sur Te1/1/8 : priorité de port 64.', h: 'interface te1/1/8, puis spanning-tree vlan 10 port-priority 64', ok: L => A.role(L, 'dist2', 'Te1/1/8', 10).role === 'Root' },
    { t: 'Bilan : quels ports sont bloqués ici, et pour quels VLAN ?', h: 'do show spanning-tree blockedports', ok: (L, S) => did(S, 'show spanning-tree blockedports') }] },
  filtre: { dev: 'acc2', net: { devs: ['dist1', 'acc2', 'mini-sw', 'pc-form04'], links: [['dist1', 'Te1/1/2', 'acc2', 'Te1/1/1'], ['acc2', 'Gi1/0/11', 'mini-sw', 'p1'], ['acc2', 'Gi1/0/12', 'mini-sw', 'p2'], ['mini-sw', 'p3', 'pc-form04', 'eth0']], cfg: { dist1: HD('dist1', `${TK('Te1/1/2')}\nexit\nspanning-tree vlan 10,40,60,99 priority 24576`), acc2: HD('acc2', `${TK('Te1/1/1')}\n${AC('range Gi1/0/11 - 12', 10, '\n spanning-tree portfast')}`) } }, steps: [
    { t: 'Un petit commutateur est branché deux fois sur acc2. Comment le spanning tree s\'en sort-il ?', h: 'show spanning-tree vlan 10', ok: (L, S) => did(S, 'show spanning-tree vlan 10') },
    { t: 'acc2 entend sa propre BPDU revenir : un port est <code>Back</code>, donc bloqué. Pas de boucle. Commets maintenant l\'erreur : <code>spanning-tree bpdufilter enable</code> sur les deux ports.', h: 'configure terminal, interface range gi1/0/11 - 12, spanning-tree bpdufilter enable', ok: L => A.storm(L).includes(10) },
    { t: 'Plus de BPDU, plus d\'arbre, et une tempête. Quels ports le journal accuse-t-il ?', h: 'do show logging | include MACFLAP', ok: (L, S) => did(S, 'show logging') },
    { t: 'Ajoute BPDU guard sur les deux ports, pour voir s\'il te sauve.', h: 'spanning-tree bpduguard enable', ok: L => P(L, 'acc2', 'Gi1/0/11').stp.bg === 'enable' && A.storm(L).includes(10) },
    { t: 'Il ne voit rien : le filtre jette les BPDU avant lui. Retire le filtre, et regarde le journal.', h: 'no spanning-tree bpdufilter', ok: L => !A.storm(L).length && L.D.acc2.ifs['Gi1/0/11'].stp.bf !== 'enable' },
    { t: 'BPDU guard, lui, vient de couper les ports. Vérifie la cause.', h: 'do show interfaces status err-disabled', ok: (L, S) => did(S, 'show interfaces status err-disabled') }] },
  pile: { dev: 'pile1', net: { devs: ['pile1', 'acc1', 'pc-form01'], links: [['pile1', 'Te1/1/1', 'acc1', 'Te1/1/1'], ['pile1', 'Te2/1/1', 'acc1', 'Te1/1/2'], ['acc1', 'Gi1/0/1', 'pc-form01', 'eth0']], cfg: { pile1: HD('pile1', `ip routing\n${SV(10, 1)}\n${TK('range Te1/1/1,Te2/1/1')}\nexit\nspanning-tree vlan 10,40,60,99 priority 24576`), acc1: HD('acc1', `${TK('range Te1/1/1 - 2', '\n channel-group 1 mode active')}\n${AC('Gi1/0/1', 10)}`) } }, steps: [
    { t: 'Combien de châssis derrière ce nom ?', h: 'show switch', ok: (L, S) => did(S, 'show switch') },
    { t: 'acc1 est relié à un port de <b>chaque</b> châssis, et attend un agrégat. Sélectionne <code>te1/1/1</code> et <code>te2/1/1</code> ensemble.', h: 'configure terminal, puis interface range te1/1/1 , te2/1/1', ok: (L, S) => S.sess.ifs.length === 2 && S.sess.ifs.includes('Te2/1/1') },
    { t: 'Groupe 1, LACP actif.', h: 'channel-group 1 mode active', ok: L => { const s = A.po(L, 'pile1', 'Po1'); return !!s && Object.values(s.mem).filter(x => x === 'P').length === 2; } },
    { t: 'Un agrégat, deux châssis. Vérifie qu\'aucun port n\'est bloqué.', h: 'do show spanning-tree vlan 10', ok: (L, S) => did(S, 'show spanning-tree vlan 10') },
    { t: 'Simule la perte du châssis 1 pour ce lien : ferme <code>te1/1/1</code>, puis teste <code>10.80.10.21</code>.', h: 'interface te1/1/1, shutdown, do ping 10.80.10.21', ok: (L, S) => P(L, 'pile1', 'Te1/1/1').shut && did(S, 'ping 10.80.10.21') && /!/.test(S.out) }] },
};
G.GAMES.kcTerm = (el, opts = {}, solve = () => {}) => {
  const sc = SCENES[opts.scene], dn = opts.dev || sc.dev || 'dist1', L = X.createLab({ id: 'demo-' + opts.scene, net: sc.net }), sess = ENG.session(L, dn);
  const S = { sess, last: '', out: '', good: false, step: 0 }; const hist = []; let hp = 0;
  el.innerHTML = `<div class="kc-g"><p class="kc-task" aria-live="polite"></p><div class="kc-term"><pre class="kc-scr" aria-live="polite" tabindex="0"></pre><label class="kc-line"><span class="kc-pr"></span><input type="text" class="kc-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande IOS XE"></label></div><div class="kc-row"><button type="button" class="btn ghost kc-hint">Indice</button><span class="kc-steps"></span></div></div>`;
  const scr = $(el, '.kc-scr'), inp = $(el, '.kc-in'), pr = $(el, '.kc-pr'), task = $(el, '.kc-task'), steps = $(el, '.kc-steps');
  const put = t => { if (t) { scr.textContent += t.replace(/\n$/, '') + '\n'; scr.scrollTop = scr.scrollHeight; } };
  const flush = () => { const q = L.R[dn].out; q.splice(0).forEach(put); };
  const draw = () => { pr.textContent = ENG.prompt(sess); steps.textContent = S.step < sc.steps.length ? `Étape ${S.step + 1} sur ${sc.steps.length}` : 'Terminé'; task.innerHTML = S.step < sc.steps.length ? sc.steps[S.step].t : `<b>C'est fait.</b> ${opts.fin || 'Tu as tapé ces commandes sur un vrai modèle de réseau : tu les retrouveras en mission.'}`; };
  ENG.exec(sess, 'enable'); flush(); put(`${dn}, IOS XE 17.9. « ? » affiche l'aide, Tab complète.`); draw();
  const run = line => {
    put(ENG.prompt(sess) + line); if (line.trim()) { hist.push(line); hp = hist.length; }
    const r = ENG.exec(sess, line); S.last = line; S.out = r.out || ''; S.good = !!r.ok; put(r.out); flush(); if (r.ask) put(r.ask);
    // une même commande ne valide qu'une étape ; les étapes d'état déjà acquises s'enchaînent
    let first = true; while (S.step < sc.steps.length && sc.steps[S.step].ok(L, S)) { S.step++; if (first) { first = false; S.last = ''; S.good = false; S.out = ''; } }
    draw(); if (S.step >= sc.steps.length && !el.dataset.done) { el.dataset.done = 1; solve(); }
  };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const v = inp.value; inp.value = ''; run(v); }
    else if (e.key === '?') { e.preventDefault(); put(ENG.prompt(sess) + inp.value + '?'); put(ENG.help(sess, inp.value)); }
    else if (e.key === 'Tab' && inp.value) { const c = ENG.complete(sess, inp.value); if (c) { e.preventDefault(); inp.value = c; } }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = Math.max(0, hp - 1); inp.value = hist[hp]; }
    else if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hp = Math.min(hist.length, hp + 1); inp.value = hist[hp] || ''; }
  });
  $(el, '.kc-hint').addEventListener('click', () => { if (S.step < sc.steps.length) { put(`(indice : ${sc.steps[S.step].h})`); inp.focus(); } });
};
X.SCENES = SCENES;
})(typeof window !== 'undefined' ? window : globalThis);

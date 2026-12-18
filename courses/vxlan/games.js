/* Uptime · Fabric VXLAN EVPN — mini-jeux propres au cours (G.GAMES).
   vxTerm   : atelier NX-OS ou Debian guidé, sur une copie isolée d'une mission (même interpréteur que les missions).
   vxEncap  : empiler les en-têtes d'une trame VXLAN, puis calculer le MTU d'underlay nécessaire.
   vxRoute  : lire une route EVPN (types 2, 3, 5) champ par champ : cliquer le bon champ de la NLRI.
   vxRt     : prévoir l'import par route-target : quels leafs apprennent quelles MAC ?
   vxFlow   : suivre un paquet routé en IRB symétrique, saut par saut, en-tête par en-tête.
   vxSize   : dimensionner une fabric (leafs, spines, liens montants) sous contraintes de ports, de sursouscription
              et de budget, et décider si elle se justifie. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, esc = K.esc;
// app/loader.js supprime G.LABS et G.ENGINE après le chargement : on garde une référence pour les ateliers vxTerm.
const LABS0 = G.LABS, ENGINE0 = G.ENGINE;
const fmt = (n, d = 0) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
function frame(el, title, tag, body) {
  el.innerHTML = `<section class="vx-game"><header><b>${esc(title)}</b><span>${esc(tag)}</span></header>${body}<p class="vx-fb" aria-live="polite"></p></section>`;
  const root = el.firstElementChild;
  return { root, q: s => root.querySelector(s), qa: s => [...root.querySelectorAll(s)], fb: (h, ok) => { const f = root.querySelector('.vx-fb'); f.innerHTML = h; f.dataset.ok = ok ? '1' : '0'; } };
}
const steps = (i, n) => `<div class="vx-steps" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i class="${k < i ? 'vx-done' : k === i ? 'vx-cur' : ''}"></i>`).join('')}</div>`;

// ---------------------------------------------------------------------------------- 1. atelier terminal
// opts : { lab, host, goal, tip, example, pre: { hôte: 'cmd\ncmd' }, check(L, api), win }
W.vxTerm = (el, o = {}, solve = () => {}) => {
  const E = G.ENGINE || ENGINE0, LABS = G.LABS || LABS0 || [];
  const spec = LABS.find(l => l.id === o.lab) || LABS[0];
  const host = o.host || Object.keys(spec.routers)[0];
  const ui = frame(el, o.goal || 'Atelier', host, `<pre class="vx-log" role="log" tabindex="0" aria-label="Sortie du terminal ${esc(host)}"></pre><form class="vx-in"><label><span class="vx-ps"></span><input aria-label="Commande pour ${esc(host)}" autocomplete="off" spellcheck="false" autocapitalize="off"></label></form><div class="vx-tools"><button type="button" data-a="tip">Indice</button><button type="button" data-a="ex">Exemple</button><button type="button" data-a="reset">Recommencer</button></div><pre class="vx-ex" hidden></pre>`);
  const log = ui.q('.vx-log'), input = ui.q('input'), ps = ui.q('.vx-ps');
  let L, S, hist = [], cur = 0, won = false;
  const add = (t, cls) => { const s = document.createElement('span'); s.textContent = t + '\n'; if (cls) s.className = 'vx-' + cls; log.appendChild(s); log.scrollTop = log.scrollHeight; };
  const reset = () => {
    L = E.createLab(spec);
    for (const [h, cmds] of Object.entries(o.pre || {})) { const P = E.session(L, h); for (const ln of cmds.split('\n')) E.exec(P, ln); }
    for (const r of Object.values(L.R)) r.out.length = 0;
    L.ev = [];
    S = E.session(L, host); hist = []; cur = 0; log.textContent = '';
    add(`${host} — copie isolée de la fabric (tes missions ne sont pas touchées)`, 'sys');
    ps.textContent = E.prompt(S); ui.fb(o.intro || 'Tape la commande puis Entrée. Tab complète, « ? » affiche l\'aide (sur un commutateur), ↑ ↓ rappellent tes essais.', true);
  };
  reset();
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'reset') { won = false; reset(); }
    if (b.dataset.a === 'tip') ui.fb(o.tip || 'Relis la consigne : quelques commandes suffisent.', true);
    if (b.dataset.a === 'ex') { const x = ui.q('.vx-ex'); x.hidden = !x.hidden; x.textContent = o.example || ''; }
    input.focus();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const c = E.complete(S, input.value); if (c) input.value = c; }
    else if (e.key === '?' && !S.noHelpKey) { e.preventDefault(); add(ps.textContent + input.value + '?'); add(E.help(S, input.value)); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); cur = Math.max(0, Math.min(hist.length, cur + (e.key === 'ArrowUp' ? -1 : 1))); input.value = hist[cur] || ''; }
    else if (e.key === 'Escape') input.value = '';
  });
  ui.q('form').addEventListener('submit', e => {
    e.preventDefault();
    const line = input.value; input.value = '';
    if (line.trim()) { hist.push(line); cur = hist.length; }
    add(ps.textContent + line, 'cmd');
    const r = E.exec(S, line) || {};
    if (r.clear) log.textContent = '';
    else if (r.out) String(r.out).split('\n').forEach(l => add(l, E.classify(l) || ''));
    const R = L.R[host]; if (R && R.out.length) { R.out.splice(0).forEach(l => add(l, E.classify(l) || 'sys')); }
    ps.textContent = r.ask || E.prompt(S);
    if (!won && typeof o.check === 'function') {
      let ok = false; try { ok = !!o.check(L, E.api); } catch (er) { ok = false; }
      if (ok) { won = true; ui.fb('<b>Objectif atteint.</b> ' + (o.win || 'Tu peux continuer.'), true); solve(); }
    }
  });
};

// ---------------------------------------------------------------------------------- 2. encapsulation VXLAN
const LAYERS = [
  { k: 'oeth', t: 'Ethernet externe', b: 14, d: 'MAC du leaf → MAC du spine (saut par saut). Pas de 802.1Q sur un lien routé.' },
  { k: 'oip', t: 'IPv4 externe', b: 20, d: 'Source = VTEP local (loopback1), destination = VTEP distant. DF positionné : l\'underlay ne fragmente pas.' },
  { k: 'udp', t: 'UDP', b: 8, d: 'Port de destination 4789 (IANA). Le port source est un hachage de la trame interne : c\'est lui qui répartit l\'ECMP.' },
  { k: 'vxlan', t: 'VXLAN', b: 8, d: 'Drapeau I = 1 et VNI sur 24 bits : 16 777 216 segments possibles.' },
  { k: 'ieth', t: 'Ethernet interne', b: 14, d: 'La trame du serveur, MAC d\'origine comprises. Le 802.1Q d\'origine est retiré : le VNI le remplace.' },
  { k: 'ip', t: 'Paquet IP du serveur', b: 1500, d: 'Jusqu\'à 1 500 octets si le serveur garde un MTU standard.' },
];
const ENC_ROUNDS = [
  { p: 'Le serveur srv-web01 garde un MTU de <b>1 500</b>. Quel MTU IP faut-il, au minimum, sur chaque lien de l\'underlay pour ne jamais perdre une trame pleine ?', a: 1550, w: '1 500 (paquet IP) + 14 (Ethernet interne) + 8 (VXLAN) + 8 (UDP) + 20 (IPv4 externe) = <b>1 550</b>. L\'Ethernet externe n\'entre pas dans le MTU IP de l\'interface. En pratique on règle 9 216 partout : marge pour le jumbo et pour l\'IPv6 dans l\'underlay.' },
  { p: 'Les hôtes de virtualisation passent en <b>jumbo 9 000</b> pour le vMotion. Quel MTU IP minimal pour l\'underlay ?', a: 9050, w: '9 000 + 50 = <b>9 050</b>. Le 9 216 des liens Nexus suffit encore : c\'est précisément pour ça qu\'on le pose dès le premier jour.' },
  { p: 'Un prestataire veut faire passer l\'underlay en <b>IPv6</b>. Le serveur reste à 1 500. Quel MTU minimal ? (en-tête IPv6 = 40 octets)', a: 1570, w: '1 500 + 14 + 8 + 8 + <b>40</b> = <b>1 570</b>. L\'IPv6 coûte 20 octets de plus que l\'IPv4 : un underlay réglé « au plus juste » à 1 550 casserait le jour de la migration.' },
];
W.vxEncap = (el, o = {}, solve = () => {}) => {
  const order = K.shuffle(LAYERS.map(x => x.k)); let built = [], phase = 0, r = 0;
  const ui = frame(el, 'Encapsuler une trame', 'VXLAN · RFC 7348', `<div class="vx-enc-q"></div><div class="vx-stack" aria-label="Trame en construction (du fil vers le serveur)"></div><div class="vx-pool" role="group" aria-label="En-têtes disponibles"></div><form class="vx-num" hidden><label>MTU minimal <input type="number" min="0" max="20000" inputmode="numeric" aria-label="MTU minimal en octets"></label><button type="submit">Valider</button></form>`);
  const draw = () => {
    ui.q('.vx-enc-q').innerHTML = phase === 0 ? '<p>Clique les en-têtes <b>dans l\'ordre où ils passent sur le fil</b>, du premier octet émis (le plus externe) jusqu\'à la charge du serveur.</p>' : steps(r, ENC_ROUNDS.length) + `<p>${ENC_ROUNDS[r].p}</p>`;
    ui.q('.vx-stack').innerHTML = built.map(k => { const x = LAYERS.find(y => y.k === k); return `<div class="vx-layer vx-l-${k}"><b>${esc(x.t)}</b><span>${x.b === 1500 ? '≤ 1 500' : x.b} o</span><small>${esc(x.d)}</small></div>`; }).join('') || '<p class="vx-mut">La trame est vide.</p>';
    ui.q('.vx-pool').innerHTML = phase === 0 ? order.filter(k => !built.includes(k)).map(k => `<button type="button" data-k="${k}">${esc(LAYERS.find(y => y.k === k).t)}</button>`).join('') : '';
    ui.q('.vx-num').hidden = phase === 0;
  };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b || phase) return;
    const want = LAYERS[built.length].k;
    if (b.dataset.k !== want) { ui.fb(`Pas encore : <b>${esc(LAYERS.find(y => y.k === b.dataset.k).t)}</b> vient plus loin. Demande-toi qui doit lire cet en-tête en premier : un spine ne regarde que l'extérieur.`, false); return; }
    built.push(want);
    if (built.length === LAYERS.length) { phase = 1; ui.fb('Trame complète : <b>50 octets</b> d\'encapsulation (14 + 20 + 8 + 8) autour de la trame du serveur. Passons au calcul.', true); }
    else ui.fb(`${esc(LAYERS.find(y => y.k === want).t)} : ${esc(LAYERS.find(y => y.k === want).d)}`, true);
    draw();
  });
  ui.q('form').addEventListener('submit', e => {
    e.preventDefault(); const v = +ui.q('input').value; const R = ENC_ROUNDS[r];
    if (v !== R.a) { ui.fb(v > R.a ? `${fmt(v)} marche, mais ce n'est pas le minimum. Additionne exactement ce que l'underlay doit transporter au niveau IP.` : `${fmt(v)} est trop court : des trames pleines seraient jetées sans bruit par un spine.`, false); return; }
    ui.fb(R.w, true); r++; ui.q('input').value = '';
    if (r >= ENC_ROUNDS.length) { ui.q('.vx-num').hidden = true; ui.fb(R.w + '<br><b>Bien vu.</b> Retiens « + 50 en IPv4, + 70 en IPv6 » et règle l\'underlay en 9 216.', true); solve(); return; }
    setTimeout(draw, K.reduce() ? 0 : 900);
  });
  draw();
};

// ---------------------------------------------------------------------------------- 3. lire une route EVPN
const ROUTE_ROUNDS = [
  { r: '[2]:[0]:[0]:[48]:[0050.56a1.1012]:[0]:[0.0.0.0]/216', q: 'Quel champ dit <b>quel type de route</b> c\'est ?', a: 0, w: '<b>[2]</b> : route de type 2, MAC/IP Advertisement. Elle annonce une adresse MAC apprise localement par un VTEP.' },
  { r: '[2]:[0]:[0]:[48]:[0050.56a1.1012]:[32]:[10.10.10.12]/272', q: 'Clique l\'<b>adresse IP de l\'hôte</b> : c\'est elle qui deviendra une route /32 dans la VRF des autres leafs.', a: 6, w: '<b>[10.10.10.12]</b>, précédée de sa longueur <b>[32]</b>. Une MAC/IP sert à la fois au pont (MAC) et au routage symétrique (route hôte avec le L3VNI).' },
  { r: '[2]:[0]:[0]:[48]:[0050.56a1.1012]:[32]:[10.10.10.12]/272', q: 'Et le champ que l\'on compare pour détecter une <b>MAC en double</b> d\'un VTEP à l\'autre ?', a: 4, w: '<b>[0050.56a1.1012]</b> : la même MAC annoncée par deux VTEP dans le même VNI déclenche le mécanisme de mobilité (numéro de séquence), puis la détection de doublon (5 déplacements en 180 s par défaut).' },
  { r: '[3]:[0]:[32]:[10.0.1.12]/88', q: 'Type 3 (Inclusive Multicast Ethernet Tag). Quel champ dit <b>à qui envoyer les BUM</b> en ingress replication ?', a: 3, w: '<b>[10.0.1.12]</b> : l\'adresse du VTEP d\'origine. Chaque route de type 3 importée ajoute ce VTEP à la liste de réplication du VNI.' },
  { r: '[5]:[0]:[0]:[24]:[10.10.10.0]/224', q: 'Type 5 (IP Prefix). Clique la <b>longueur du préfixe</b> annoncé.', a: 3, w: '<b>[24]</b> : un sous-réseau entier, pas un hôte. C\'est ce qui rend joignables les hôtes silencieux et ce qui transporte la route par défaut du border leaf.' },
  { r: '[5]:[0]:[0]:[0]:[0.0.0.0]/224', q: 'Cette route vient du border leaf. Que contient le champ <b>préfixe</b> ?', a: 4, w: '<b>[0.0.0.0]</b> avec une longueur <b>[0]</b> : la route par défaut. Elle arrive dans la VRF des leafs avec le segid du L3VNI et la Router MAC du border leaf.' },
];
W.vxRoute = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || ROUTE_ROUNDS; let i = 0, miss = 0;
  const ui = frame(el, 'Lire une route EVPN', 'NLRI · RFC 7432 / 9136', `${o.intro ? `<div class="vx-intro">${o.intro}</div>` : ''}<div class="vx-rq"></div><div class="vx-nlri" role="group" aria-label="Champs de la route"></div>`);
  const draw = () => {
    const x = R[i]; const parts = x.r.replace(/\/\d+$/, '').split(':'); const len = x.r.match(/\/\d+$/)[0];
    ui.q('.vx-rq').innerHTML = steps(i, R.length) + `<p>${x.q}</p>`;
    ui.q('.vx-nlri').innerHTML = parts.map((p, k) => `<button type="button" data-k="${k}" class="vx-f">${esc(p)}</button>${k < parts.length - 1 ? '<span>:</span>' : ''}`).join('') + `<span class="vx-len">${esc(len)}</span>`;
  };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return; const x = R[i];
    if (+b.dataset.k !== x.a) { miss++; b.classList.add('vx-ko'); ui.fb('Ce champ-là ne répond pas à la question. Repère d\'abord le type entre crochets en tête, puis compte les champs.', false); return; }
    b.classList.add('vx-ok'); ui.fb(x.w, true); i++;
    if (i >= R.length) { ui.fb(x.w + `<br><b>${R.length} routes lues${miss ? ` (${miss} erreur${miss > 1 ? 's' : ''})` : ' sans faute'}.</b> Tu sais maintenant lire « show bgp l2vpn evpn » sans traducteur.`, true); solve(); return; }
    setTimeout(draw, K.reduce() ? 0 : 1100);
  });
  draw();
};

// ---------------------------------------------------------------------------------- 4. import par route-target
const RT_ROUNDS = [
  { p: 'Trois leafs, VNI 10010, tous en <code>route-target import auto</code> et <code>export auto</code> (AS 65001). Coche les leafs qui apprennent les MAC de chaque émetteur.', cfg: { leaf1: ['auto', 'auto'], leaf2: ['auto', 'auto'], leaf3: ['auto', 'auto'] }, w: '« auto » vaut 65001:10010 en import comme en export : tout le monde importe tout le monde. C\'est le cas nominal d\'une fabric iBGP à un seul AS.' },
  { p: 'Une faute de frappe sur leaf2 : <code>route-target import 65001:10100</code> (export toujours auto). Qui apprend quoi ?', cfg: { leaf1: ['auto', 'auto'], leaf2: ['65001:10100', 'auto'], leaf3: ['auto', 'auto'] }, w: 'leaf2 continue d\'exporter 65001:10010 : leaf1 et leaf3 apprennent ses MAC. Mais leaf2 n\'importe plus rien. La panne est <b>asymétrique</b> : l\'un voit l\'autre, l\'inverse est faux. Typique d\'un route-target.' },
  { p: 'leaf3 appartient à une autre fabric en eBGP, AS 65003. Tous les leafs restent en <code>auto</code>.', cfg: { leaf1: ['auto', 'auto'], leaf2: ['auto', 'auto'], leaf3: ['auto', 'auto'] }, asn: { leaf3: 65003 }, w: '« auto » dépend de l\'AS : leaf3 exporte et importe 65003:10010. Plus personne ne s\'entend avec lui. Entre AS différents, on fixe des RT manuels identiques (ex. 10010:10010) ou on réécrit l\'AS.' },
];
W.vxRt = (el, o = {}, solve = () => {}) => {
  const R = RT_ROUNDS; let i = 0; const LF = ['leaf1', 'leaf2', 'leaf3'];
  const ui = frame(el, 'Qui importe quoi ?', 'route-target', '<div class="vx-rtq"></div><div class="vx-rtg"></div><button type="button" class="vx-primary" data-a="ok">Vérifier</button>');
  const rt = (x, n, v) => v === 'auto' ? `${(x.asn && x.asn[n]) || 65001}:10010` : v;
  const truth = x => { const t = {}; for (const rcv of LF) for (const snd of LF) if (rcv !== snd) t[rcv + '|' + snd] = rt(x, rcv, x.cfg[rcv][0]) === rt(x, snd, x.cfg[snd][1]); return t; };
  let sel = {};
  const draw = () => {
    const x = R[i]; sel = {};
    ui.q('.vx-rtq').innerHTML = steps(i, R.length) + `<p>${x.p}</p><table class="vx-cfg"><thead><tr><th>Leaf</th><th>import</th><th>export</th></tr></thead><tbody>${LF.map(n => `<tr><th>${n}${x.asn && x.asn[n] ? ' (AS ' + x.asn[n] + ')' : ''}</th><td><code>${esc(x.cfg[n][0])}</code></td><td><code>${esc(x.cfg[n][1])}</code></td></tr>`).join('')}</tbody></table>`;
    ui.q('.vx-rtg').innerHTML = `<table class="vx-mx"><caption>Coche : la ligne apprend les MAC de la colonne</caption><thead><tr><th scope="col">reçoit ↓ / émet →</th>${LF.map(n => `<th scope="col">${n}</th>`).join('')}</tr></thead><tbody>${LF.map(r => `<tr><th scope="row">${r}</th>${LF.map(c => r === c ? '<td class="vx-na">—</td>' : `<td><button type="button" aria-pressed="false" data-c="${r}|${c}" aria-label="${r} apprend les MAC de ${c}">·</button></td>`).join('')}</tr>`).join('')}</tbody></table>`;
  };
  ui.root.addEventListener('click', e => {
    const c = e.target.closest('[data-c]');
    if (c) { const k = c.dataset.c; sel[k] = !sel[k]; c.setAttribute('aria-pressed', String(sel[k])); c.textContent = sel[k] ? '✓' : '·'; return; }
    if (!e.target.closest('[data-a=ok]')) return;
    const t = truth(R[i]); const bad = Object.keys(t).filter(k => !!sel[k] !== t[k]);
    if (bad.length) { ui.fb(`${bad.length} case${bad.length > 1 ? 's' : ''} fausse${bad.length > 1 ? 's' : ''}. Pour chaque couple : l'export de l'émetteur figure-t-il dans l'import du récepteur ? « auto » = AS:VNI de <b>ce</b> leaf.`, false); return; }
    ui.fb(R[i].w, true); i++;
    if (i >= R.length) { solve(); return; }
    setTimeout(draw, K.reduce() ? 0 : 1600);
  });
  draw();
};

// ---------------------------------------------------------------------------------- 5. dimensionner une fabric
const PRICE = { leaf: 19000, spine: 27000, optic: 450, supportPct: 0.14 };
const SIZE_ROUNDS = [
  { p: '<b>DC Marne, phase 1.</b> 36 serveurs, chacun en double attachement 2 × 25 G (une carte par leaf d\'une paire vPC). Leaf : 48 ports 25 G + 6 ports 100 G (dont 2 réservés au peer-link). Spine : 32 ports 100 G. Contraintes : sursouscription ≤ 3:1, deux spines au moins, budget matériel ≤ 160 k€.', srv: 36, maxOver: 3, budget: 160000, maxLoss: 50 },
  { p: '<b>Phase 2, dans trois ans.</b> La billetterie nationale arrive : 120 serveurs en 2 × 25 G, sursouscription ≤ 3:1, budget matériel ≤ 260 k€. Nouvelle exigence du contrat : la perte d\'un spine ne doit pas retirer plus de <b>25 %</b> de la capacité montante.', srv: 120, maxOver: 3, budget: 260000, maxLoss: 25 },
];
W.vxSize = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || SIZE_ROUNDS; let i = 0; const st = { leaves: 2, spines: 2, up: 2 };
  const ui = frame(el, 'Dimensionner la fabric', 'leaf-spine', '<div class="vx-szq"></div><div class="vx-sz" role="group" aria-label="Paramètres"></div><div class="vx-szr" aria-live="polite"></div><button type="button" class="vx-primary" data-a="ok">Valider ce dimensionnement</button>');
  const calc = () => {
    const x = R[i]; const pairs = st.leaves / 2; const portsAvail = st.leaves * 48; const portsNeed = x.srv * 2;
    const down = 48 * 25, upBw = st.up * 100; const over = down / upBw;
    const spinePorts = st.leaves * st.up / st.spines; const okSpread = st.up % st.spines === 0;
    const hw = st.leaves * PRICE.leaf + st.spines * PRICE.spine + (st.leaves * st.up * 2 + st.leaves * 4) * PRICE.optic;
    return { pairs, portsAvail, portsNeed, over, spinePorts, okSpread, hw, run: hw * PRICE.supportPct };
  };
  const ctrl = (k, lab, min, max, step) => `<div class="vx-ctl"><span>${lab}</span><button type="button" data-d="${k}|-${step}" aria-label="Moins de ${lab}">−</button><output data-o="${k}">${st[k]}</output><button type="button" data-d="${k}|${step}" aria-label="Plus de ${lab}">+</button></div>`;
  const draw = () => {
    const x = R[i]; ui.q('.vx-szq').innerHTML = steps(i, R.length) + `<p>${x.p}</p>`;
    ui.q('.vx-sz').innerHTML = ctrl('leaves', 'leafs (par paires)', 2, 16, 2) + ctrl('spines', 'spines', 1, 4, 1) + ctrl('up', 'liens 100 G montants par leaf', 1, 4, 1);
    show();
  };
  const show = () => {
    const x = R[i], c = calc();
    for (const k of Object.keys(st)) { const e = ui.q(`[data-o=${k}]`); if (e) e.textContent = st[k]; }
    const row = (ok, t) => `<li class="${ok ? 'vx-ok' : 'vx-ko'}">${ok ? '✔' : '✖'} ${t}</li>`;
    ui.q('.vx-szr').innerHTML = `<ul class="vx-chk">${row(c.portsAvail >= c.portsNeed, `Ports serveurs : ${c.portsNeed} nécessaires, ${c.portsAvail} disponibles`)}${row(c.over <= x.maxOver, `Sursouscription par leaf : ${fmt(c.over, 2)}:1 (1 200 G vers les serveurs / ${st.up * 100} G montants ; cible ≤ ${fmt(x.maxOver, 1)}:1)`)}${row(st.spines >= 2 && 100 / st.spines <= x.maxLoss, `Spines : ${st.spines} — la perte d'un spine retire ${fmt(100 / st.spines)} % de la capacité montante (maximum admis ${x.maxLoss} %)`)}${row(c.okSpread && c.spinePorts <= 32, `Chaque spine reçoit ${fmt(c.spinePorts, 1)} liens sur 32 ports${c.okSpread ? '' : ' — liens montants non répartis également entre les spines'}`)}${row(c.hw <= x.budget, `Matériel ≈ ${fmt(c.hw)} € (optiques comprises) ; support ≈ ${fmt(c.run)} €/an — budget ${fmt(x.budget)} €`)}</ul>`;
  };
  ui.root.addEventListener('click', e => {
    const d = e.target.closest('[data-d]');
    if (d) { const [k, v] = d.dataset.d.split('|'); const lim = { leaves: [2, 16], spines: [1, 4], up: [1, 4] }[k]; st[k] = Math.max(lim[0], Math.min(lim[1], st[k] + +v)); show(); return; }
    if (!e.target.closest('[data-a=ok]')) return;
    const x = R[i], c = calc();
    const ok = c.portsAvail >= c.portsNeed && c.over <= x.maxOver && st.spines >= 2 && 100 / st.spines <= x.maxLoss && c.okSpread && c.spinePorts <= 32 && c.hw <= x.budget;
    if (!ok) { ui.fb('Une contrainte au moins n\'est pas tenue (lignes en ✖). Commence par le nombre de paires de leafs pour les ports, puis ajuste les liens montants pour la sursouscription, et regarde le budget en dernier.', false); return; }
    const minLeaves = Math.ceil(c.portsNeed / 48 / 2) * 2;
    ui.fb(st.leaves > minLeaves ? `Valide, mais ${st.leaves - minLeaves} leafs de plus que le nécessaire : ${fmt((st.leaves - minLeaves) * PRICE.leaf)} € immobilisés. Un responsable garde la marge dans les ports libres, pas dans des boîtiers en trop.` : `Dimensionnement tenu au plus juste : ${st.leaves} leafs, ${st.spines} spines, ${st.up} × 100 G montants, ${fmt(c.over, 2)}:1. La croissance se fera en ajoutant des paires de leafs, sans toucher aux spines tant qu'il leur reste des ports.`, true);
    i++;
    if (i >= R.length) { solve(); return; }
    setTimeout(draw, K.reduce() ? 0 : 1800);
  });
  draw();
};

// ---------------------------------------------------------------------------------- 6. suivre un paquet routé
const HOPS = [{ k: 'web', t: 'srv-web01', s: '10.10.10.11' }, { k: 'l1', t: 'leaf1', s: 'VTEP 10.0.1.11' }, { k: 'sp', t: 'spine1', s: 'underlay' }, { k: 'l2', t: 'leaf2', s: 'VTEP 10.0.1.12' }, { k: 'db', t: 'srv-db01', s: '10.10.20.21' }];
const FLOW_ROUNDS = [
  { seg: [0, 1], q: 'srv-web01 envoie un paquet à srv-db01 (autre sous-réseau). Quelle <b>MAC de destination</b> met-il dans sa trame ?', f: [['MAC source', '0050.56a1.1011'], ['MAC destination', '?'], ['IP', '10.10.10.11 → 10.10.20.21'], ['TTL', '64']], o: ['2020.0000.00aa (passerelle anycast)', '0050.56a1.2021 (srv-db01)', 'Router MAC de leaf2'], a: 0, w: 'Destination hors de son sous-réseau : le serveur envoie à sa <b>passerelle</b>, résolue par ARP en MAC anycast 2020.0000.00aa. Il ignore tout de la fabric.' },
  { seg: [1, 2], q: 'leaf1 route le paquet dans la VRF AURORA et l\'encapsule. Quelles <b>adresses IP externes</b> ?', f: [['IP externe', '?'], ['UDP', 'dst 4789'], ['VNI', '…'], ['IP interne', '10.10.10.11 → 10.10.20.21']], o: ['10.10.10.11 → 10.10.20.21', '10.0.1.11 → 10.0.1.12', '10.0.0.11 → 10.0.0.12'], a: 1, w: 'Les adresses externes sont celles des <b>VTEP</b> (loopback1) : 10.0.1.11 vers 10.0.1.12, le next-hop de la route /32 de srv-db01. Les loopback0 servent à BGP, pas aux tunnels.' },
  { seg: [1, 2], q: 'Quel <b>VNI</b> leaf1 écrit-il dans l\'en-tête VXLAN ?', f: [['IP externe', '10.0.1.11 → 10.0.1.12'], ['UDP', 'dst 4789'], ['VNI', '?'], ['IP interne', '10.10.10.11 → 10.10.20.21']], o: ['10010, le VNI du VLAN d\'origine', '10020, le VNI du VLAN de destination', '50001, le L3VNI de la VRF'], a: 2, w: 'En IRB symétrique, le transit routé se fait sur le <b>L3VNI</b> : la route porte « segid: 50001 ».' },
  { seg: [1, 2], q: 'Et la <b>MAC de destination interne</b>, dans la trame encapsulée ?', f: [['VNI', '50001'], ['MAC interne source', 'Router MAC de leaf1'], ['MAC interne destination', '?'], ['TTL interne', '63']], o: ['La Router MAC de leaf2, portée par sa route de type 2', 'La MAC de srv-db01, apprise par la route de type 2', '2020.0000.00aa, la passerelle anycast'], a: 0, w: 'leaf1 envoie le paquet routé <b>au leaf</b>, pas au serveur : la MAC interne est la Router MAC de leaf2 (communauté « Router MAC » de la route MAC/IP). Le TTL a déjà perdu 1.' },
  { seg: [2, 3], q: 'Que fait spine1 de ce paquet ?', f: [['Ce que voit le spine', 'IP 10.0.1.11 → 10.0.1.12, UDP 4789'], ['Table utilisée', '?']], o: ['Il désencapsule, lit la MAC interne et réencapsule', 'Il route sur l\'IP externe, comme n\'importe quel paquet', 'Il consulte sa table EVPN pour choisir le leaf'], a: 1, w: 'Le spine n\'a ni VTEP ni VNI : il <b>route sur l\'en-tête externe</b> vers 10.0.1.12. Sa table EVPN ne sert qu\'à réfléchir les routes, jamais à acheminer.' },
  { seg: [3, 4], q: 'leaf2 désencapsule, route du L3VNI vers le VLAN 20 et livre la trame. Quelle <b>MAC source</b> et quel <b>TTL</b> voit srv-db01 ?', f: [['MAC source', '?'], ['MAC destination', '0050.56a1.2021'], ['IP', '10.10.10.11 → 10.10.20.21'], ['TTL', '?']], o: ['Router MAC de leaf1, TTL 63', '2020.0000.00aa, TTL 62', '0050.56a1.1011, TTL 64'], a: 1, w: 'leaf2 route à son tour : la trame part de sa passerelle anycast du VLAN 20 (2020.0000.00aa) et le TTL a perdu un second point : <b>62</b>. Deux routages, d\'où « symétrique ».' },
];
W.vxFlow = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || FLOW_ROUNDS; let i = 0;
  const ui = frame(el, 'Suivre un paquet routé', 'IRB symétrique', `<svg viewBox="0 0 640 90" class="vx-flow" role="img" aria-label="Chemin srv-web01, leaf1, spine1, leaf2, srv-db01"></svg><div class="vx-rq"></div><table class="vx-cfg vx-hdr"><tbody></tbody></table><div class="vx-pool vx-opts" role="group" aria-label="Réponses"></div>`);
  const draw = () => {
    const x = R[i]; const xs = HOPS.map((_, k) => 50 + k * 135);
    ui.q('.vx-flow').innerHTML = HOPS.map((h, k) => `${k ? `<line x1="${xs[k - 1] + 26}" y1="34" x2="${xs[k] - 26}" y2="34" class="vx-fl ${k - 1 === x.seg[0] ? 'vx-cur' : k - 1 < x.seg[0] ? 'vx-done' : ''}"/>` : ''}<g class="vx-fn ${x.seg.includes(k) ? 'vx-cur' : ''}"><rect x="${xs[k] - 26}" y="20" width="52" height="28" rx="7"/><text x="${xs[k]}" y="66">${esc(h.t)}</text><text x="${xs[k]}" y="81" class="vx-fs">${esc(h.s)}</text></g>`).join('');
    ui.q('.vx-rq').innerHTML = steps(i, R.length) + `<p>${x.q}</p>`;
    ui.q('.vx-hdr tbody').innerHTML = x.f.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td><code>${esc(v)}</code></td></tr>`).join('');
    ui.q('.vx-opts').innerHTML = x.o.map((t, j) => `<button type="button" data-j="${j}">${esc(t)}</button>`).join('');
  };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-j]'); if (!b) return; const x = R[i];
    if (+b.dataset.j !== x.a) { b.disabled = true; ui.fb('Non. Demande-toi qui, à ce saut, lit cet en-tête : le serveur, le leaf ou le spine ?', false); return; }
    ui.fb(x.w, true); i++;
    if (i >= R.length) { ui.q('.vx-opts').innerHTML = ''; ui.fb(x.w + '<br><b>Paquet livré.</b> Deux routages (leaf1 puis leaf2), un seul VNI de transit, et un spine qui ne voit que l\'underlay.', true); solve(); return; }
    setTimeout(draw, K.reduce() ? 0 : 1300);
  });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

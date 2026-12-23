/* Uptime — cours ENCL2 : mini-jeux propres au cours. Les réponses sont recalculées par le simulateur (DTP, LACP,
   spanning tree, régions MST) ou par une règle, jamais lues dans une liste figée. */
(function (G) {
'use strict';
const K = G.GAMEKIT, X = G.EL2, ENG = G.ENGINE, esc = K.esc;
const $ = (r, s) => r.querySelector(s);
const code = s => `<code class="el-mono">${esc(s)}</code>`;
// boutons de choix : renvoie l'index choisi, une seule fois
function choices(b, opts, onPick) {
  const box = document.createElement('div'); box.className = 'el-ch'; box.setAttribute('role', 'group');
  opts.forEach((o, k) => { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn el-opt'; bt.dataset.k = k; bt.innerHTML = o; bt.addEventListener('click', () => { if (box.dataset.lock) return; box.dataset.lock = 1; box.querySelectorAll('button').forEach(x => { x.disabled = true; }); bt.classList.add('el-picked'); onPick(k); }); box.appendChild(bt); });
  b.appendChild(box); return box;
}
const mark = (box, good) => box.querySelectorAll('button')[good].classList.add('el-good');

// ------------------------------------------------------------------ 1. négociations : DTP (domaine compris) et EtherChannel
const swp = o => Object.assign(X.mkPort(), o), dev = dom => ({ kind: 'sw', vtp: { domain: dom } });
function dtpRes(a, b) { const mis = X.domMis(dev(a.d), dev(b.d)); const A = X.dtp(swp(a), swp(b), 'sw', mis), B = X.dtp(swp(b), swp(a), 'sw', mis); return A === B ? (A === 'trunk' ? 0 : 1) : 2; }
function ecRes(a, b) {
  if (a === 'on' || b === 'on') return a === b ? 0 : 2; if (X.protoOf(a) !== X.protoOf(b)) return 1;
  return [a, b].some(x => x === 'active' || x === 'desirable') ? 0 : 1;
}
const D = 'AURORA';
const NEGO = {
  dtp: [
    { a: { mode: 'desirable', d: D }, b: { mode: 'auto', d: D }, w: '<code>desirable</code> propose, <code>auto</code> accepte, et les deux sont dans le même domaine VTP : trunk.' },
    { a: { mode: 'auto', d: D }, b: { mode: 'auto', d: D }, w: 'Deux <code>auto</code> attendent chacun une proposition. Personne ne parle le premier : accès des deux côtés, dans le VLAN 1. C\'est l\'état d\'un Catalyst 9000 sorti du carton.' },
    { a: { mode: 'desirable', d: D }, b: { mode: 'desirable', d: 'ENTREPOT-OLD' }, w: 'Les modes s\'accordent, mais les trames DTP portent le nom du domaine VTP : il diffère, elles sont rejetées. Le journal affiche <code>%DTP-5-DOMAINMISMATCH</code> et les deux ports restent en accès.' },
    { a: { mode: 'trunk', d: D }, b: { mode: 'auto', d: D }, w: '<code>mode trunk</code> sans <code>nonegotiate</code> continue d\'émettre du DTP : le côté <code>auto</code> l\'entend et passe en trunk.' },
    { a: { mode: 'trunk', nonego: true, d: D }, b: { mode: 'desirable', d: D }, w: 'Avec <code>nonegotiate</code>, le côté forcé se tait. Même <code>desirable</code> ne reçoit aucune réponse : trunk d\'un côté, accès de l\'autre. Le côté accès se plaint d\'une BPDU étiquetée (<code>*TYPE_Inc</code>).' },
    { a: { mode: 'trunk', nonego: true, d: D }, b: { mode: 'trunk', nonego: true, d: 'ENTREPOT-OLD' }, w: 'Deux trunks statiques ne négocient rien : le domaine VTP n\'entre plus en jeu. C\'est la configuration la plus robuste, et la règle chez Aurora.' },
  ],
  ec: [
    { a: 'active', b: 'passive', w: 'Un seul côté qui parle suffit : LACP se forme.' },
    { a: 'passive', b: 'passive', w: 'Deux côtés qui écoutent : aucun LACPDU ne circule, <code>show lacp neighbor</code> est vide. Les membres ne s\'agrègent pas.' },
    { a: 'desirable', b: 'auto', w: 'PAgP : <code>desirable</code> propose, <code>auto</code> accepte. L\'équivalent exact de active et passive.' },
    { a: 'desirable', b: 'active', w: 'PAgP d\'un côté, LACP de l\'autre : deux langues différentes. Chaque côté croit être seul.' },
    { a: 'on', b: 'on', w: '<code>on</code> ne négocie rien : l\'agrégat existe parce que tu l\'as dit. Il fonctionne… tant que le câblage est parfait.' },
    { a: 'on', b: 'active', w: '<code>on</code> agrège sans demander, le voisin LACP n\'agrège pas : une boucle est possible. La garde EtherChannel coupe les ports du côté <code>on</code> (<code>channel-misconfig</code>).' },
  ],
};
G.GAMES.elNego = (el, opts = {}, solve = () => {}) => {
  const dt = opts.k !== 'ec'; const R = NEGO[dt ? 'dtp' : 'ec'].filter((r, i) => !opts.only || opts.only.includes(i));
  const fm = x => dt ? `switchport mode ${x.mode === 'trunk' ? 'trunk' : 'dynamic ' + x.mode}${x.nonego ? ' + nonegotiate' : ''}` : `channel-group 1 mode ${x}`;
  K.rounds(el, R, (b, r, done) => {
    const truth = dt ? dtpRes(r.a, r.b) : ecRes(r.a, r.b); const side = (n, x) => `<span class="el-box"><b>${n}</b><br>${code(fm(x))}${dt ? `<br><small>domaine VTP ${esc(x.d)}</small>` : ''}</span>`;
    b.innerHTML = `<div class="el-g"><div class="el-flow">${side('sw-log01', r.a)}<span class="el-arw" aria-hidden="true">↔</span>${side('sw-log02', r.b)}</div><p>${dt ? 'Quel est l\'état opérationnel du lien ?' : 'Que devient l\'agrégat de deux liens ?'}</p></div>`;
    const o = dt ? ['Trunk des deux côtés', 'Accès des deux côtés', 'Incohérent : trunk d\'un côté, accès de l\'autre'] : ['Agrégat formé, membres en (P)', 'Pas d\'agrégat, membres suspendus ou indépendants', 'Ports du côté on en err-disabled'];
    const box = choices($(b, '.el-g'), o, k => { mark(box, truth); done(k === truth, r.w); });
  }, solve, dt ? 'Deux questions à chaque fois : qui propose, et les deux côtés s\'écoutent-ils ?' : 'Même langue ? Quelqu\'un parle ? Et si un côté n\'écoute pas du tout ?');
};

// ------------------------------------------------------------------ 2. les quatre listes de « show interfaces trunk »
const TR = [
  { v: 65, al: [60, 70, 99], db: [60, 65, 70, 99], fw: [60, 65, 70, 99], w: 'Le VLAN 65 n\'est même pas dans la liste <b>autorisée</b> : quelqu\'un a oublié <code>add</code> ou écrasé la liste.' },
  { v: 70, al: [60, 65, 70, 99], db: [60, 65, 99], fw: [60, 65, 99], w: 'Autorisé, mais absent de la liste des VLAN <b>actifs</b> : il n\'existe pas dans la base VLAN, ou il est suspendu. <code>show vlan brief</code> tranche.' },
  { v: 60, al: [60, 65, 70, 99], db: [60, 65, 70, 99], fw: [65, 70], w: 'Autorisé et actif, mais pas <b>transmis</b> : le spanning tree bloque ce port pour ce VLAN (rôle Altn), ou le port est incohérent. Ce n\'est pas toujours une panne : un autre lien transmet peut-être.' },
  { v: 99, al: [60, 65, 70, 99], db: [60, 65, 70, 99], fw: [60, 65, 70, 99], w: 'Le VLAN 99 franchit les trois étapes de ce côté. Cherche <b>en face</b> : ces listes ne décrivent que ton extrémité du lien.' },
];
G.GAMES.elListes = (el, opts = {}, solve = () => {}) => K.rounds(el, TR, (b, r, done) => {
  const act = r.al.filter(v => r.db.includes(v)), fw = act.filter(v => r.fw.includes(v)); const truth = !r.al.includes(r.v) ? 0 : !act.includes(r.v) ? 1 : !fw.includes(r.v) ? 2 : 3; const f = l => X.fmtVlans(l);
  b.innerHTML = `<div class="el-g"><pre class="el-log el-neutral">sw-log01# show interfaces te1/1/1 trunk

Port        Mode             Encapsulation  Status        Native vlan
Te1/1/1     on               802.1q         trunking      999

Port        Vlans allowed on trunk
Te1/1/1     ${f(r.al)}

Port        Vlans allowed and active in management domain
Te1/1/1     ${f(act)}

Port        Vlans in spanning tree forwarding state and not pruned
Te1/1/1     ${f(fw)}</pre><p>Un équipement du <b>VLAN ${r.v}</b> ne répond plus. À quelle étape le VLAN disparaît-il ?</p></div>`;
  const box = choices($(b, '.el-g'), ['Il n\'est pas autorisé sur le trunk', 'Il est autorisé, mais pas actif dans la base VLAN', 'Il est actif, mais le spanning tree ne le transmet pas ici', 'Il passe partout de ce côté : regarder l\'autre extrémité'], k => { mark(box, truth); done(k === truth, r.w); });
}, solve, 'Lis de haut en bas : chaque liste est un filtre de plus. Le VLAN disparaît à une étape, et l\'étape donne la cause.');

// ------------------------------------------------------------------ 3. lecture de sortie : cliquer la ligne qui trahit le défaut
// opts.rounds : [{ p: question, out: [lignes], a: index (ou liste d'index), w: explication }]
G.GAMES.elLire = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds, (b, r, done) => {
  const good = [].concat(r.a);
  b.innerHTML = `<div class="el-g"><p>${r.p}</p><div class="el-out" role="group" aria-label="Sortie de commande : choisis une ligne">${r.out.map((l, k) => l.trim() ? `<button type="button" class="el-ln" data-k="${k}"><code>${esc(l)}</code></button>` : '<span class="el-ln el-void"> </span>').join('')}</div></div>`;
  const box = $(b, '.el-out');
  box.addEventListener('click', e => {
    const t = e.target.closest('button.el-ln'); if (!t || box.dataset.lock) return; box.dataset.lock = 1; const k = +t.dataset.k;
    box.querySelectorAll('button').forEach(x => { x.disabled = true; if (good.includes(+x.dataset.k)) x.classList.add('el-good'); }); if (!good.includes(k)) t.classList.add('el-picked');
    done(good.includes(k), r.w);
  });
}, solve, opts.intro || 'Clique la ligne qui répond à la question. À l\'examen comme en astreinte, tout est dans la sortie.');

// ------------------------------------------------------------------ 4. LACP max-bundle : qui est actif, qui attend ?
const RES = [
  { max: 2, A: { sys: 4096, mac: '7c21.0e4c.1100' }, B: { sys: 32768, mac: '7c21.0e4c.2200' }, p: [['Te1/1/6', 32768, 100], ['Te1/1/7', 100, 32768], ['Te1/1/8', 100, 32768]], w: 'sw-log01 a la plus petite priorité système : ses priorités de port décident, celles de sw-log02 sont ignorées. Te1/1/7 et Te1/1/8 (100) passent avant Te1/1/6 (32768).' },
  { max: 2, A: { sys: 32768, mac: '7c21.0e4c.1100' }, B: { sys: 32768, mac: '7c21.0e4c.2200' }, p: [['Te1/1/6', 32768, 32768], ['Te1/1/7', 32768, 32768], ['Te1/1/8', 32768, 1]], w: 'Priorités système égales : la plus petite adresse MAC décide, donc sw-log01. Chez lui, toutes les priorités de port sont égales : le plus petit numéro de port gagne. Le <code>1</code> posé sur sw-log02 ne sert à rien.' },
  { max: 1, A: { sys: 32768, mac: '7c21.0e4c.1100' }, B: { sys: 100, mac: '7c21.0e4c.2200' }, p: [['Te1/1/6', 1, 32768], ['Te1/1/7', 32768, 200], ['Te1/1/8', 32768, 100]], w: 'Cette fois sw-log02 décide (100). Un seul membre actif : le port de priorité 100 chez lui, Te1/1/8.' },
];
G.GAMES.elReserve = (el, opts = {}, solve = () => {}) => K.rounds(el, RES, (b, r, done) => {
  const kA = String(r.A.sys).padStart(5, '0') + r.A.mac, kB = String(r.B.sys).padStart(5, '0') + r.B.mac, c = kA < kB ? 1 : 2;
  const act = r.p.map((x, k) => [x[c], k]).sort((a, z) => a[0] - z[0] || a[1] - z[1]).slice(0, r.max).map(x => x[1]);
  b.innerHTML = `<div class="el-g"><p><code>lacp max-bundle ${r.max}</code> des deux côtés, trois liens câblés. Coche ${r.max > 1 ? 'les <b>' + r.max + '</b> membres qui seront actifs' : 'le <b>seul</b> membre qui sera actif'} (P). Sous chaque commutateur : sa priorité système et sa MAC, puis la priorité de chaque port.</p><div class="el-scroll"><table class="el-tab"><thead><tr><th>Lien</th><th>sw-log01<br><small>système ${r.A.sys}<br>${r.A.mac}</small></th><th>sw-log02<br><small>système ${r.B.sys}<br>${r.B.mac}</small></th><th>Actif ?</th></tr></thead><tbody>${r.p.map((x, k) => `<tr><td>${x[0]}</td><td>${x[1]}</td><td>${x[2]}</td><td><label class="el-ck"><input type="checkbox" data-k="${k}" aria-label="${x[0]} actif"> (P)</label></td></tr>`).join('')}</tbody></table></div><div class="el-row"><button type="button" class="btn el-ok" disabled>Valider</button></div></div>`;
  const cks = [...b.querySelectorAll('input')], ok = $(b, '.el-ok');
  b.addEventListener('change', () => { ok.disabled = cks.filter(x => x.checked).length !== r.max; });
  ok.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; ok.disabled = true; cks.forEach((x, k) => { x.disabled = true; x.closest('tr').classList.toggle('el-goodrow', act.includes(k)); }); done(cks.every((x, k) => x.checked === act.includes(k)), r.w); });
}, solve, 'D\'abord : quel système décide (la plus petite priorité système, puis la plus petite MAC) ? Ensuite seulement : ses priorités de port.');

// ------------------------------------------------------------------ 5. rôles RSTP : l'état vient du simulateur
const T0 = 'switchport mode trunk\nswitchport nonegotiate';
const role = (devs, links, cfg) => {
  const net = { devs, links, cfg: {} }; for (const d of devs) net.cfg[d] = `hostname ${d}\nvlan 60\n${links.flatMap(l => [[l[0], l[1]], [l[2], l[3]]]).filter(x => x[0] === d).map(x => `interface ${x[1]}\n${T0}`).join('\n')}\n${cfg[d] || ''}`;
  return X.createLab({ id: 'role', net });
};
const ROLES = [
  { t: 'sw-log01 est racine (priorité 24576). Trois liens 10 Gbit/s.', devs: { 'sw-log01': [120, 46], 'sw-log02': [520, 46], 'sw-quai-a': [320, 176] }, links: [['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1'], ['sw-log02', 'Te1/1/1', 'sw-quai-a', 'Te1/1/2']], cfg: { 'sw-log01': 'spanning-tree vlan 60 priority 24576', 'sw-log02': 'spanning-tree vlan 60 priority 28672' }, ask: [['sw-log02', 'Te1/1/7'], ['sw-quai-a', 'Te1/1/1'], ['sw-quai-a', 'Te1/1/2'], ['sw-log02', 'Te1/1/1']], w: 'Chaque pont non racine a un port racine, celui du chemin le moins cher. Sur le lien sw-log02 / sw-quai-a, les deux sont à coût 2 : la plus petite priorité de pont (28672) prend le rôle désigné, l\'autre bout devient alternate.' },
  { t: 'Deux liens parallèles, non agrégés, vers la racine sw-log01.', devs: { 'sw-log01': [130, 100], 'sw-log02': [510, 100] }, links: [['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/8', 'sw-log02', 'Te1/1/8']], cfg: { 'sw-log01': 'spanning-tree vlan 60 priority 24576\ninterface Te1/1/8\nspanning-tree vlan 60 port-priority 64' }, ask: [['sw-log01', 'Te1/1/7'], ['sw-log02', 'Te1/1/7'], ['sw-log02', 'Te1/1/8']], w: 'Même coût, même émetteur : on compare l\'identifiant du port <b>émetteur</b>, donc celui de sw-log01. Sa priorité 64 sur Te1/1/8 passe avant 128 : sw-log02 choisit Te1/1/8. Tous les ports de la racine sont désignés.' },
  { t: 'sw-quai-b : lien direct vers la racine sw-log01 avec un coût réglé à 10.', devs: { 'sw-log01': [120, 46], 'sw-log02': [520, 46], 'sw-quai-b': [320, 176] }, links: [['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/2', 'sw-quai-b', 'Te1/1/1'], ['sw-log02', 'Te1/1/2', 'sw-quai-b', 'Te1/1/2']], cfg: { 'sw-log01': 'spanning-tree vlan 60 priority 24576', 'sw-log02': 'spanning-tree vlan 60 priority 28672', 'sw-quai-b': 'interface Te1/1/1\nspanning-tree vlan 60 cost 10' }, ask: [['sw-quai-b', 'Te1/1/1'], ['sw-quai-b', 'Te1/1/2'], ['sw-log02', 'Te1/1/2']], w: 'Par le lien direct : 10. Par sw-log02 : 2 + 2 = 4. Le port racine est Te1/1/2, et le lien direct devient alternate, prêt à reprendre immédiatement.' },
];
const RN = ['Root', 'Desg', 'Altn'];
function rolesSvg(r) {
  let s = ''; const cnt = {}, seen = {};
  r.links.forEach(l => { const k = l[0] + l[2]; cnt[k] = (cnt[k] || 0) + 1; });
  const pts = {};
  r.links.forEach(l => { const k = l[0] + l[2], i = seen[k] = (seen[k] || 0) + 1; const off = (i - (cnt[k] + 1) / 2) * 44, [x1, y1] = r.devs[l[0]], [x2, y2] = r.devs[l[2]]; const horiz = y1 === y2; const oy = horiz ? off : 0; s += `<line x1="${x1}" y1="${y1 + oy}" x2="${x2}" y2="${y2 + oy}" class="el-gl"/>`; pts[l[0] + '|' + l[1]] = [x1 + (x2 - x1) * .3, y1 + oy + (y2 - y1) * .36]; pts[l[2] + '|' + l[3]] = [x1 + (x2 - x1) * (horiz ? .7 : .74), y1 + oy + (y2 - y1) * (horiz ? 1 : .66)]; });
  r.ask.forEach(([d, i], k) => { const [x, y] = pts[d + '|' + i]; s += `<circle cx="${x}" cy="${y}" r="11" class="el-num"/><text x="${x}" y="${y + 4}" class="el-numt">${k + 1}</text>`; });
  for (const [n, [x, y]] of Object.entries(r.devs)) s += `<g class="el-nd${n === 'sw-log01' ? ' on' : ''}"><rect x="${x - 56}" y="${y - 17}" width="112" height="34" rx="8"/><text x="${x}" y="${y + 4}">${n}</text></g>`;
  return s;
}
G.GAMES.elRoles = (el, opts = {}, solve = () => {}) => K.rounds(el, ROLES, (b, r, done) => {
  const L = role(Object.keys(r.devs), r.links, r.cfg), truth = r.ask.map(([d, i]) => X.vstate(L, d, i, 60).role);
  b.innerHTML = `<div class="el-g"><p>${esc(r.t)} Donne le rôle de chaque port numéroté.</p><svg viewBox="0 0 640 220" class="el-gsvg" role="img" aria-label="Topologie : ${esc(r.t)}">${rolesSvg(r)}</svg><div class="el-asks">${r.ask.map(([d, i], k) => `<label><span><b>${k + 1}.</b> ${d} ${i}</span><select data-k="${k}"><option value="">Rôle…</option>${RN.map(x => `<option>${x}</option>`).join('')}</select></label>`).join('')}</div><div class="el-row"><button type="button" class="btn el-ok" disabled>Valider</button></div></div>`;
  const ss = [...b.querySelectorAll('select')], ok = $(b, '.el-ok'); b.addEventListener('change', () => { ok.disabled = ss.some(x => !x.value) || !!b.dataset.lock; });
  ok.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; ok.disabled = true; ss.forEach((x, k) => { x.disabled = true; x.classList.add(x.value === truth[k] ? 'el-good' : 'el-picked'); }); done(ss.every((x, k) => x.value === truth[k]), `Rôles : ${truth.map((t, k) => `<b>${k + 1}</b> ${t}`).join(', ')}. ${r.w}`); });
}, solve, 'Un port racine par pont non racine, un port désigné par lien, le reste est alternate. Les départages : coût, pont émetteur, port émetteur.');

// ------------------------------------------------------------------ 6. régions MST : qui est avec qui ?
const REF = { n: 'ENTREPOT', r: 3, m: { 1: [60, 99], 2: [65, 70] } };
const REG = [
  { c: { 'sw-log02': REF, 'sw-quai-a': { n: 'Entrepot', r: 3, m: REF.m }, 'sw-quai-b': REF }, w: 'Le nom est sensible à la casse : <code>Entrepot</code> n\'est pas <code>ENTREPOT</code>. sw-quai-a forme une région à lui seul.' },
  { c: { 'sw-log02': REF, 'sw-quai-a': { n: 'ENTREPOT', r: 2, m: REF.m }, 'sw-quai-b': { n: 'ENTREPOT', r: 3, m: { 1: [60, 99], 2: [65] } } }, w: 'Révision différente pour l\'un, VLAN 70 resté dans l\'instance 0 pour l\'autre : deux intrus, donc trois régions en tout. La révision MST ne s\'incrémente pas toute seule et ne se propage pas, contrairement à celle de VTP.' },
  { c: { 'sw-log02': { n: 'ENTREPOT', r: 3, m: { 1: [65, 70], 2: [60, 99] } }, 'sw-quai-a': REF, 'sw-quai-b': REF }, w: 'Les mêmes VLAN sont regroupés, mais les numéros d\'instance sont inversés : la table diffère, donc l\'empreinte (digest) aussi.' },
];
const rk = c => X.regionKey({ stp: { mode: 'mst', mst: { name: c.n, rev: c.r, map: c.m } } });
G.GAMES.elRegions = (el, opts = {}, solve = () => {}) => K.rounds(el, REG, (b, r, done) => {
  const card = (n, c, ref) => `<div class="el-card">${ref ? `<b>${n}</b><small>référence</small>` : `<label class="el-ck"><input type="checkbox" data-n="${n}"> <b>${n}</b></label><small>même région ?</small>`}<pre>Name      [${esc(c.n)}]\nRevision  ${c.r}\n1         ${X.fmtVlans(c.m[1])}\n2         ${X.fmtVlans(c.m[2])}</pre></div>`;
  b.innerHTML = `<div class="el-g"><p>Coche les commutateurs qui sont dans la <b>même région MST</b> que sw-log01.</p><div class="el-cards">${card('sw-log01', REF, true)}${Object.entries(r.c).map(([n, c]) => card(n, c)).join('')}</div><div class="el-row"><button type="button" class="btn el-ok">Valider</button></div></div>`;
  $(b, '.el-ok').addEventListener('click', e => { if (b.dataset.lock) return; b.dataset.lock = 1; e.target.disabled = true; let good = true; b.querySelectorAll('input').forEach(x => { const same = rk(r.c[x.dataset.n]) === rk(REF); x.disabled = true; if (x.checked !== same) good = false; x.closest('.el-card').classList.add(same ? 'el-good' : 'el-out2'); }); done(good, r.w); });
}, solve, 'Trois attributs, tous identiques, ou deux régions différentes : le nom, la révision, la table VLAN / instance.');

// ------------------------------------------------------------------ 7. quelle protection sur quel port ?
const PROT = ['Root guard', 'PortFast + BPDU guard', 'Aucune des deux'];
const PLACE = [
  { p: 'sw-quai-a <code>Gi1/0/1</code>, vers un terminal de préparation', a: 1, w: 'Un terminal ne parle jamais STP : le port peut transmettre tout de suite, et toute BPDU y est anormale.' },
  { p: 'sw-log01 <code>Gi1/0/10</code>, vers <code>sw-prepa</code>, le commutateur d\'Ondalis', a: 0, w: 'Un vrai commutateur est attendu ici : ses BPDU sont normales, sauf si elles prétendent à la racine. BPDU guard couperait le lien à la première BPDU.' },
  { p: 'sw-quai-a <code>Te1/1/1</code>, lien montant vers la racine sw-log01', a: 2, w: 'Ce port <b>doit</b> recevoir des BPDU supérieures : c\'est son port racine. Root guard le mettrait aussitôt en root-inconsistent, et BPDU guard le couperait.' },
  { p: 'sw-log01 <code>Te1/1/1</code>, vers sw-quai-a', a: 0, w: 'Port désigné de la racine vers l\'accès : aucune racine ne doit jamais apparaître de ce côté. Root guard y a sa place.' },
  { p: 'sw-log02 <code>Po1</code>, vers sw-log01 (sw-log02 est la racine de secours)', a: 2, w: 'C\'est le port racine de sw-log02 : root guard y couperait le lien entre distributions. Et si sw-log01 tombe puis revient, il doit pouvoir reprendre la racine par ici.' },
];
G.GAMES.elProtege = (el, opts = {}, solve = () => {}) => K.rounds(el, PLACE, (b, r, done) => {
  b.innerHTML = `<div class="el-g"><p>${r.p}. Quelle protection ?</p></div>`; const box = choices($(b, '.el-g'), PROT, k => { mark(box, r.a); done(k === r.a, r.w); });
}, solve, 'Pose-toi une seule question : quelles BPDU ce port a-t-il le droit de recevoir ?');

// ------------------------------------------------------------------ 8. terminal guidé, branché sur le vrai simulateur
// Chaque scène crée une petite topologie ; une étape est validée par l'état du réseau ou par la commande tapée.
const VLS = 'vlan 60\n name LOGISTIQUE\nvlan 65\n name CONVOYEURS\nvlan 70\n name VIDEO\nvlan 99\n name GESTION\nvlan 999\n name NATIF';
const H = (n, x) => `hostname ${n}\nvtp domain AURORA\nvtp mode transparent\n${VLS}\n${x}`;
const TK = (i, x = '') => `interface ${i}\n switchport trunk native vlan 999\n switchport trunk allowed vlan 60,65,70,99\n switchport mode trunk\n switchport nonegotiate${x}`;
const word = (a, b) => b.toLowerCase().startsWith(a.toLowerCase()) || (X.normIf(a) && X.normIf(a) === X.normIf(b));
const did = (S, want) => { const t = S.last.trim().split(/\s+/), w = want.split(' '); if (/^do$/i.test(t[0])) t.shift(); return S.good && t.length === w.length && t.every((x, i) => word(x, w[i])); };
const P = (L, d, i) => L.D[d].ifs[i], A = X.api;
const TWO = (a, b, links) => ({ devs: ['sw-log01', 'sw-log02'], links: links.map(k => ['sw-log01', 'Te1/1/' + k, 'sw-log02', 'Te1/1/' + k]), cfg: { 'sw-log01': H('sw-log01', a), 'sw-log02': H('sw-log02', b) } });
const MST = 'spanning-tree mst configuration\n name ENTREPOT\n revision 3\n instance 1 vlan 60,99\n instance 2 vlan 65,70\n exit\nspanning-tree mode mst';
const SCENES = {
  dtp: { net: { devs: ['sw-log01', 'sw-quai-a'], links: [['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1']], cfg: { 'sw-log01': H('sw-log01', 'interface Te1/1/1\n switchport mode dynamic desirable'), 'sw-quai-a': H('sw-quai-a', '') } }, steps: [
    { t: 'Le lien vers sw-quai-a s\'est formé tout seul. Regarde le <b>mode administratif</b> (ce qui est demandé) et le <b>mode opérationnel</b> (ce qui est obtenu) de <code>te1/1/1</code>.', h: 'show interfaces te1/1/1 switchport', ok: (L, S) => did(S, 'show interfaces te1/1/1 switchport') },
    { t: 'Maintenant, l\'état de DTP lui-même : ligne <code>TOS/TAS/TNS</code> (état obtenu / demandé / négocié), voisin entendu, trames rejetées.', h: 'show dtp interface te1/1/1', ok: (L, S) => did(S, 'show dtp interface te1/1/1') },
    { t: 'Fige ce trunk. Entre en configuration, dans l\'interface, et force le mode trunk.', h: 'configure terminal, interface te1/1/1, switchport mode trunk', ok: L => P(L, 'sw-log01', 'Te1/1/1').mode === 'trunk' },
    { t: 'Le port est forcé, mais il parle encore DTP. Fais-le taire.', h: 'switchport nonegotiate', ok: L => P(L, 'sw-log01', 'Te1/1/1').nonego },
    { t: 'Reviens en mode privilégié et relis DTP sur ce port : <code>NONEGOTIATE</code>, <code>Enabled: no</code>.', h: 'end, puis show dtp interface te1/1/1', ok: (L, S) => did(S, 'show dtp interface te1/1/1') },
    { t: 'Et la conséquence ? En face, sw-quai-a est resté <code>dynamic auto</code>. Affiche les trunks : le tien est là, mais le sien est retombé en accès. <b>Un trunk statique se configure des deux côtés</b>.', h: 'show interfaces trunk', ok: (L, S) => did(S, 'show interfaces trunk') }] },
  allowed: { net: { devs: ['sw-log01', 'sw-quai-a'], links: [['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1']], cfg: { 'sw-log01': H('sw-log01', TK('Te1/1/1')).replace('allowed vlan 60,65,70,99', 'allowed vlan 60,99'), 'sw-quai-a': H('sw-quai-a', TK('Te1/1/1')) } }, steps: [
    { t: 'Il faut ajouter le VLAN 65 sur ce trunk. Regarde d\'abord ce qui y passe.', h: 'show interfaces trunk', ok: (L, S) => did(S, 'show interfaces trunk') },
    { t: 'Fais exprès l\'erreur la plus chère du métier : sous <code>te1/1/1</code>, tape <code>switchport trunk allowed vlan 65</code>, sans <code>add</code>.', h: 'configure terminal, interface te1/1/1, switchport trunk allowed vlan 65', ok: L => String(P(L, 'sw-log01', 'Te1/1/1').allowed) === '65' },
    { t: 'Constate les dégâts sans quitter la configuration, grâce à <code>do</code>.', h: 'do show interfaces trunk', ok: (L, S) => did(S, 'show interfaces trunk') },
    { t: 'La liste a été <b>remplacée</b> : 60 et 99 ont disparu, gestion comprise. Répare en <b>ajoutant</b> 60, 70 et 99.', h: 'switchport trunk allowed vlan add 60,70,99', ok: L => String(P(L, 'sw-log01', 'Te1/1/1').allowed) === '60,65,70,99' },
    { t: 'Dernier contrôle : la base VLAN, pour vérifier que chaque VLAN autorisé existe et est <code>active</code>.', h: 'end, puis show vlan brief', ok: (L, S) => did(S, 'show vlan brief') }] },
  lacp: { net: TWO(TK('range Te1/1/7 - 8'), TK('range Te1/1/7 - 8', '\n channel-group 1 mode active'), [7, 8]), steps: [
    { t: 'sw-log02 est prêt, en LACP actif. Chez toi, rien. Sélectionne les deux ports d\'un coup : <code>interface range te1/1/7 - 8</code>.', h: 'configure terminal, puis interface range te1/1/7 - 8', ok: (L, S) => S.sess.ifs.length === 2 },
    { t: 'Mets-les dans le groupe 1, en LACP actif. IOS crée l\'interface <code>Port-channel1</code> au passage.', h: 'channel-group 1 mode active', ok: L => A.po(L, 'sw-log01', 'Po1') && Object.values(A.po(L, 'sw-log01', 'Po1').mem).every(x => x === 'P') },
    { t: 'Vérifie le résumé : <code>Po1(SU)</code> veut dire couche 2 (S) et en service (U), <code>(P)</code> veut dire agrégé.', h: 'do show etherchannel summary', ok: (L, S) => did(S, 'show etherchannel summary') },
    { t: 'Qui est en face ? Affiche le voisin LACP. Drapeau <code>SA</code> : LACPDU lents (S), mode actif (A).', h: 'do show lacp neighbor', ok: (L, S) => did(S, 'show lacp neighbor') },
    { t: 'Désormais, la configuration se fait <b>sur l\'agrégat</b> et descend sur les membres. Sous <code>interface port-channel 1</code>, retire le VLAN 70.', h: 'interface port-channel 1, puis switchport trunk allowed vlan remove 70', ok: L => String(P(L, 'sw-log01', 'Po1').allowed) === '60,65,99' && String(P(L, 'sw-log01', 'Te1/1/7').allowed) === '60,65,99' },
    { t: 'Prouve que les membres ont suivi.', h: 'do show running-config interface te1/1/7', ok: (L, S) => did(S, 'show running-config interface te1/1/7') }] },
  proto: { net: TWO(TK('range Te1/1/7 - 8', '\n channel-group 1 mode desirable'), TK('range Te1/1/7 - 8', '\n channel-group 1 mode active'), [7, 8]), steps: [
    { t: 'Deux ports, aucun agrégat. Lis la colonne <code>Protocol</code> et les drapeaux.', h: 'show etherchannel summary', ok: (L, S) => did(S, 'show etherchannel summary') },
    { t: 'PAgP entend-il quelqu\'un ? Interroge-le.', h: 'show pagp neighbor', ok: (L, S) => did(S, 'show pagp neighbor') },
    { t: 'Personne : en face, on parle LACP. Tente le changement direct : sous <code>interface range te1/1/7 - 8</code>, tape <code>channel-group 1 mode active</code>, et lis la réponse.', h: 'configure terminal, interface range te1/1/7 - 8, channel-group 1 mode active', ok: (L, S) => /mismatch/.test(S.out) },
    { t: 'Un groupe ne mélange pas deux protocoles, même le temps d\'une commande. Vide d\'abord le groupe.', h: 'no channel-group', ok: L => !P(L, 'sw-log01', 'Te1/1/7').cg && !P(L, 'sw-log01', 'Te1/1/8').cg },
    { t: 'Puis remets les deux ports, en LACP cette fois.', h: 'channel-group 1 mode active', ok: L => A.po(L, 'sw-log01', 'Po1') && Object.values(A.po(L, 'sw-log01', 'Po1').mem).every(x => x === 'P') }] },
  bundle: { net: TWO(TK('range Te1/1/6 - 8', '\n channel-group 10 mode active'), TK('range Te1/1/6 - 8', '\n channel-group 10 mode active') + '\ninterface Port-channel10\n lacp max-bundle 2\n port-channel min-links 2', [6, 7, 8]), steps: [
    { t: 'Trois fibres dans <code>Po10</code>. L\'autre côté limite déjà à deux membres actifs. Qui attend en réserve ? Lis les drapeaux.', h: 'show etherchannel summary', ok: (L, S) => did(S, 'show etherchannel summary') },
    { t: 'Le <code>(H)</code> est sur Te1/1/8. Applique la même limite chez toi, sous <code>interface port-channel 10</code>.', h: 'configure terminal, interface port-channel 10, lacp max-bundle 2', ok: L => P(L, 'sw-log01', 'Po10').maxb === 2 },
    { t: 'Un seul lien survivant serait saturé : exige au moins deux membres, sinon l\'agrégat tombe et le trafic prend l\'autre chemin.', h: 'port-channel min-links 2', ok: L => P(L, 'sw-log01', 'Po10').minl === 2 },
    { t: 'C\'est toi qui dois choisir la réserve : donne à ce commutateur une priorité système LACP de 4096.', h: 'lacp system-priority 4096', ok: L => L.D['sw-log01'].lsp === 4096 },
    { t: 'Préfère Te1/1/8 : priorité de port 100 (plus petit = préféré).', h: 'interface te1/1/8, puis lacp port-priority 100', ok: L => P(L, 'sw-log01', 'Te1/1/8').lpp === 100 },
    { t: 'Vérifie : colonne <code>State</code>, <code>bndl</code> (agrégé) ou <code>hot-sby</code> (réserve).', h: 'do show lacp internal', ok: (L, S) => did(S, 'show lacp internal') }] },
  rstp: { net: TWO(TK('range Te1/1/7 - 8'), TK('range Te1/1/7 - 8') + '\nspanning-tree vlan 60,65,70,99 priority 24576', [7, 8]), steps: [
    { t: 'Qui est racine, VLAN par VLAN, et par quel port y vas-tu ? Une seule commande.', h: 'show spanning-tree root', ok: (L, S) => did(S, 'show spanning-tree root') },
    { t: 'Zoom sur le VLAN 60 : Root ID (la racine), Bridge ID (toi), puis le rôle de chaque port.', h: 'show spanning-tree vlan 60', ok: (L, S) => did(S, 'show spanning-tree vlan 60') },
    { t: 'Deviens racine des VLAN 60 et 99 avec une priorité de 20480.', h: 'configure terminal, puis spanning-tree vlan 60,99 priority 20480', ok: L => A.rootOf(L, 'sw-log02', 60) === 'sw-log01' && A.rootOf(L, 'sw-log02', 99) === 'sw-log01' },
    { t: 'Pour le VLAN 65, sw-log02 reste racine, et ton port racine est Te1/1/7. Fais-le passer sur Te1/1/8 en rendant Te1/1/7 plus cher : coût 10, pour le VLAN 65 seulement.', h: 'interface te1/1/7, puis spanning-tree vlan 65 cost 10', ok: L => A.role(L, 'sw-log01', 'Te1/1/8', 65).role === 'Root' },
    { t: 'Pour le VLAN 60, c\'est <b>toi</b> l\'émetteur des BPDU : une priorité de port chez toi change le choix d\'en face. Donne 64 à Te1/1/8.', h: 'interface te1/1/8, puis spanning-tree vlan 60 port-priority 64', ok: L => A.role(L, 'sw-log02', 'Te1/1/8', 60).role === 'Root' },
    { t: 'Liste les ports bloqués de ce commutateur : un seul VLAN devrait rester concerné par Te1/1/7… et un autre par Te1/1/8.', h: 'do show spanning-tree blockedports', ok: (L, S) => did(S, 'show spanning-tree blockedports') }] },
  mst: { net: TWO(TK('Te1/1/7'), TK('Te1/1/7') + '\n' + MST + '\nspanning-tree mst 0 priority 24576', [7]), steps: [
    { t: 'sw-log02 est déjà en MST. Entre en configuration, puis dans le sous-mode de région.', h: 'configure terminal, puis spanning-tree mst configuration', ok: (L, S) => S.sess.mode === 'mst' },
    { t: 'Donne le nom de la région, exactement : <code>ENTREPOT</code>.', h: 'name ENTREPOT', ok: (L, S) => S.sess.pend && S.sess.pend.name === 'ENTREPOT' },
    { t: 'La révision : 3. C\'est un simple numéro, à taper à la main sur chaque commutateur.', h: 'revision 3', ok: (L, S) => S.sess.pend && S.sess.pend.rev === 3 },
    { t: 'La table : instance 1 pour les VLAN 60 et 99, instance 2 pour 65 et 70.', h: 'instance 1 vlan 60,99, puis instance 2 vlan 65,70', ok: (L, S) => S.sess.pend && String(S.sess.pend.map[1]) === '60,99' && String(S.sess.pend.map[2]) === '65,70' },
    { t: 'Rien n\'est encore appliqué. Relis ce qui va partir.', h: 'show pending', ok: (L, S) => did(S, 'show pending') },
    { t: 'Sors du sous-mode (c\'est la sortie qui applique), puis active MST.', h: 'exit, puis spanning-tree mode mst', ok: L => L.D['sw-log01'].stp.mode === 'mst' && X.regionKey(L.D['sw-log01']) === X.regionKey(L.D['sw-log02']) },
    { t: 'Compare d\'un coup d\'œil avec un voisin : l\'empreinte de la table des instances.', h: 'do show spanning-tree mst configuration digest', ok: (L, S) => did(S, 'show spanning-tree mst configuration digest') },
    { t: 'Enfin, l\'arbre : aucun <code>Bound(…)</code> dans la colonne Type, vous êtes dans la même région.', h: 'do show spanning-tree mst', ok: (L, S) => did(S, 'show spanning-tree mst') }] },
  guard: { net: { devs: ['sw-log01', 'sw-log02', 'sw-prepa', 'term-quai01'], links: [['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Gi1/0/10', 'sw-prepa', 'Gi1/0/11'], ['sw-log01', 'Gi1/0/1', 'term-quai01', 'eth0']], cfg: { 'sw-log01': H('sw-log01', TK('Te1/1/7') + '\n' + TK('Gi1/0/10') + '\ninterface Gi1/0/1\n switchport access vlan 60\n switchport mode access\nexit\nspanning-tree vlan 60,65,70,99 priority 24576'), 'sw-log02': H('sw-log02', TK('Te1/1/7')), 'sw-prepa': H('sw-prepa', TK('Gi1/0/11') + '\nspanning-tree vlan 60 priority 0') } }, steps: [
    { t: 'Tu devrais être racine partout. Vérifie.', h: 'show spanning-tree root', ok: (L, S) => did(S, 'show spanning-tree root') },
    { t: 'Le VLAN 60 est parti chez Ondalis, par Gi1/0/10. Interdis à ce port de mener à une racine.', h: 'configure terminal, interface g1/0/10, spanning-tree guard root', ok: L => A.inc(L, 'sw-log01', 'Gi1/0/10') === 'ROOT' },
    { t: 'Le port reste allumé, mais il est bloqué pour le VLAN 60. Où cela se lit-il ?', h: 'do show spanning-tree inconsistentports', ok: (L, S) => did(S, 'show spanning-tree inconsistentports') },
    { t: 'Au tour du terminal, Gi1/0/1 : passage immédiat en transmission.', h: 'interface g1/0/1, puis spanning-tree portfast', ok: L => P(L, 'sw-log01', 'Gi1/0/1').stp.pf === 'edge' },
    { t: 'Et toute BPDU reçue doit couper ce port.', h: 'spanning-tree bpduguard enable', ok: L => P(L, 'sw-log01', 'Gi1/0/1').stp.bg === 'enable' },
    { t: 'Programme la relance automatique après une coupure par BPDU guard, toutes les 600 secondes (deux commandes globales).', h: 'errdisable recovery cause bpduguard, puis errdisable recovery interval 600', ok: L => L.D['sw-log01'].err.causes.includes('bpduguard') && L.D['sw-log01'].err.interval === 600 },
    { t: 'Contrôle le port en détail : « portfast mode », « Bpdu guard is enabled ».', h: 'do show spanning-tree interface g1/0/1 detail', ok: (L, S) => did(S, 'show spanning-tree interface g1/0/1 detail') }] },
};
G.GAMES.elTerm = (el, opts = {}, solve = () => {}) => {
  const sc = SCENES[opts.scene], dn = opts.dev || 'sw-log01', L = X.createLab({ id: 'demo-' + opts.scene, net: sc.net }), sess = ENG.session(L, dn);
  const S = { sess, last: '', out: '', good: false, step: 0 }; const hist = []; let hp = 0;
  el.innerHTML = `<div class="el-g"><p class="el-task" aria-live="polite"></p><div class="el-term"><pre class="el-scr" aria-live="polite" tabindex="0"></pre><label class="el-line"><span class="el-pr"></span><input type="text" class="el-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande IOS XE"></label></div><div class="el-row"><button type="button" class="btn ghost el-hint">Indice</button><span class="el-steps"></span></div></div>`;
  const scr = $(el, '.el-scr'), inp = $(el, '.el-in'), pr = $(el, '.el-pr'), task = $(el, '.el-task'), steps = $(el, '.el-steps');
  const put = t => { if (t) { scr.textContent += t.replace(/\n$/, '') + '\n'; scr.scrollTop = scr.scrollHeight; } };
  const flush = () => { const q = L.R[dn].out; q.splice(0).forEach(put); };
  const draw = () => { pr.textContent = ENG.prompt(sess); steps.textContent = S.step < sc.steps.length ? `Étape ${S.step + 1} sur ${sc.steps.length}` : 'Terminé'; task.innerHTML = S.step < sc.steps.length ? sc.steps[S.step].t : `<b>C'est fait.</b> ${opts.fin || 'Tu as tapé ces commandes sur un vrai modèle de réseau : tu les retrouveras en mission.'}`; };
  ENG.exec(sess, 'enable'); flush(); put(`${dn}, IOS XE 17.12. « ? » affiche l'aide, Tab complète.`); draw();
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
  $(el, '.el-hint').addEventListener('click', () => { if (S.step < sc.steps.length) { put(`(indice : ${sc.steps[S.step].h})`); inp.focus(); } });
};
X.SCENES = SCENES;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours L2 : mini-jeux propres au métier. Chaque réponse est recalculée par une règle
   (apprentissage MAC, étiquetage 802.1Q, élection STP, négociation DTP/LACP), jamais lue dans une liste figée. */
(function (G) {
'use strict';
const K = G.GAMEKIT, esc = K.esc;
const $ = (r, s) => r.querySelector(s);
const code = s => `<code class="l2-mono">${esc(s)}</code>`;
// boutons de choix : renvoie l'index choisi au rappel, une seule fois
function choices(b, opts, onPick) {
  const box = document.createElement('div'); box.className = 'l2-ch'; box.setAttribute('role', 'group');
  opts.forEach((o, k) => { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn l2-opt'; bt.innerHTML = o; bt.addEventListener('click', () => { if (box.dataset.lock) return; box.dataset.lock = 1; box.querySelectorAll('button').forEach(x => { x.disabled = true; }); bt.classList.add('l2-picked'); onPick(k, bt); }); box.appendChild(bt); });
  b.appendChild(box); return box;
}
function mark(box, good) { box.querySelectorAll('button')[good].classList.add('l2-good'); }

// ------------------------------------------------------------------ 1. table MAC pas à pas
const MAC_HOSTS = { 'adm-ql01': ['bc24.115e.7a01', 'Gi1/0/2'], 'pc-accueil': ['bc24.1170.0a03', 'Gi1/0/3'], 'imp-rh01': ['0017.c8a2.3f10', 'Gi1/0/10'], 'sw-coeur01 (Vlan10)': ['7c21.0e4a.c14a', 'Te1/1/1'] };
const MAC_FRAMES = [
  { s: 'adm-ql01', d: 'BCAST', what: 'requête ARP « qui a 10.10.10.1 ? »' },
  { s: 'sw-coeur01 (Vlan10)', d: 'adm-ql01', what: 'réponse ARP de la passerelle' },
  { s: 'adm-ql01', d: 'imp-rh01', what: 'travail d\'impression (l\'imprimante n\'a encore rien émis)' },
  { s: 'imp-rh01', d: 'adm-ql01', what: 'accusé de réception de l\'imprimante' },
  { s: 'pc-accueil', d: 'imp-rh01', what: 'travail d\'impression depuis l\'accueil' },
  { s: 'adm-ql01', d: 'sw-coeur01 (Vlan10)', what: 'paquet vers Internet, envoyé à la MAC de la passerelle' },
];
G.GAMES.l2Mac = (el, opts = {}, solve = () => {}) => {
  const table = {}; let step = 0;
  K.rounds(el, MAC_FRAMES, (b, r, done) => {
    // état de la table AVANT cette trame (rejoué depuis le début, indépendamment des réponses)
    for (const k of Object.keys(table)) delete table[k];
    MAC_FRAMES.slice(0, MAC_FRAMES.indexOf(r)).forEach(f => { table[MAC_HOSTS[f.s][0]] = MAC_HOSTS[f.s][1]; });
    const [smac, inP] = MAC_HOSTS[r.s]; const bc = r.d === 'BCAST'; const dmac = bc ? 'ffff.ffff.ffff' : MAC_HOSTS[r.d][0];
    const known = !bc && table[dmac];
    const truth = bc || !known ? 0 : known === inP ? 2 : 1;
    const fwdPort = known || MAC_HOSTS[r.d === 'BCAST' ? r.s : r.d][1];
    const rows = Object.entries(table).map(([m, p]) => `<tr><td>10</td><td>${m}</td><td>DYNAMIC</td><td>${p}</td></tr>`).join('') || '<tr><td colspan="4">(table vide pour le VLAN 10)</td></tr>';
    b.innerHTML = `<div class="l2-g"><p>Trame ${step = MAC_FRAMES.indexOf(r) + 1} : ${esc(r.what)}.<br>Source ${code(smac)} reçue sur ${code(inP)}, destination ${code(dmac)}.</p><table class="l2-tab"><caption>show mac address-table vlan 10 (avant la trame)</caption><thead><tr><th>Vlan</th><th>Mac Address</th><th>Type</th><th>Ports</th></tr></thead><tbody>${rows}</tbody></table><p>Que fait sw-acces01 de cette trame ?</p></div>`;
    const opts2 = ['Inonder : la copier sur tous les ports du VLAN 10 sauf celui d\'arrivée', `Transmettre uniquement vers ${code(fwdPort === inP ? 'Te1/1/1' : fwdPort)}`, 'Filtrer : source et destination sont derrière le même port'];
    const box = choices($(b, '.l2-g'), opts2, k => {
      mark(box, truth);
      const why = truth === 0 ? (bc ? 'Une diffusion est toujours inondée dans son VLAN.' : `La MAC ${dmac} n'est pas (encore) dans la table : trame « unicast inconnue », inondée.`) : truth === 1 ? `La table connaît ${dmac} sur ${known} : transmission sur ce seul port.` : 'La destination est apprise sur le port d\'arrivée : le commutateur jette la trame.';
      done(k === truth, `${why} Dans tous les cas, il apprend (ou rafraîchit) ${smac} sur ${inP} : c'est la <b>source</b> qui remplit la table.`);
    });
  }, solve, 'Un commutateur apprend les adresses sources et décide d\'après les adresses destination. Suis la table au fil des trames.');
};

// ------------------------------------------------------------------ 2. étiquetage 802.1Q
// entrée et sortie : { m: 'access', v } ou { m: 'trunk', n: natif, a: [autorisés] }
function vlanIn(p, tag) {
  if (p.m === 'access') return tag == null ? p.v : null;
  if (tag == null) return p.a.includes(p.n) ? p.n : null;
  return p.a.includes(tag) ? tag : null;
}
function tagOut(p, v) { if (v == null) return 'drop'; if (p.m === 'access') return p.v === v ? 'untag' : 'drop'; if (!p.a.includes(v)) return 'drop'; return v === p.n ? 'untag' : 'tag'; }
const pDesc = p => p.m === 'access' ? `accès VLAN ${p.v}` : `trunk, natif ${p.n}, autorisés ${p.a.join(',')}`;
const TAG_R = [
  { i: { m: 'access', v: 10 }, tag: null, o: { m: 'trunk', n: 999, a: [10, 20, 30, 99] }, w: 'La trame entre sans étiquette sur un port d\'accès : elle appartient au VLAN 10. Sur le trunk, 10 n\'est pas le natif : elle sort avec l\'étiquette 10.' },
  { i: { m: 'trunk', n: 999, a: [10, 20, 30, 99] }, tag: 20, o: { m: 'access', v: 20 }, w: 'Étiquette 20 autorisée sur le trunk ; le port d\'accès VLAN 20 la délivre sans étiquette. Le poste ne voit jamais de 802.1Q.' },
  { i: { m: 'trunk', n: 999, a: [10, 20, 30, 99] }, tag: null, o: { m: 'trunk', n: 1, a: [1, 10, 999] }, w: 'Sans étiquette sur le premier trunk, elle tombe dans le natif 999. Le second trunk a 1 pour natif : 999 y est étiqueté. Remarque : deux natifs différents de part et d\'autre d\'un même lien, c\'est le « VLAN hopping » et l\'incohérence PVID.' },
  { i: { m: 'trunk', n: 999, a: [10, 20, 30, 99] }, tag: 40, o: { m: 'trunk', n: 999, a: [10, 20, 30, 40, 99] }, w: 'Le VLAN 40 n\'est pas dans la liste autorisée du trunk d\'entrée : la trame est jetée dès l\'arrivée.' },
  { i: { m: 'access', v: 30 }, tag: null, o: { m: 'access', v: 10 }, w: 'VLAN 30 d\'un côté, port d\'accès VLAN 10 de l\'autre : sans routeur, aucun passage. C\'est toute la raison d\'être d\'un VLAN.' },
  { i: { m: 'trunk', n: 99, a: [10, 99] }, tag: null, o: { m: 'trunk', n: 999, a: [10, 99, 999] }, w: 'Natif 99 en entrée, donc VLAN 99 ; en sortie, 99 n\'est pas natif (999) : étiquetée 99. Préférer un natif inutilisé (999) évite que le VLAN de gestion voyage sans étiquette.' },
];
G.GAMES.l2Tag = (el, opts = {}, solve = () => {}) => K.rounds(el, TAG_R, (b, r, done) => {
  const v = vlanIn(r.i, r.tag), out = tagOut(r.o, v);
  const truth = out === 'drop' ? 2 : out === 'untag' ? 0 : 1;
  b.innerHTML = `<div class="l2-g"><div class="l2-flow"><span class="l2-box">${r.tag == null ? 'trame sans étiquette' : 'étiquette 802.1Q ' + r.tag}</span><span class="l2-arw" aria-hidden="true">→</span><span class="l2-box">entrée : ${esc(pDesc(r.i))}</span><span class="l2-arw" aria-hidden="true">→</span><span class="l2-box">sortie : ${esc(pDesc(r.o))}</span></div><p>Comment la trame quitte-t-elle le port de sortie ?</p></div>`;
  const opts2 = ['Sans étiquette', `Avec l'étiquette 802.1Q ${v != null ? v : r.tag || '?'}`, 'Elle ne sort pas (jetée ou VLAN absent)'];
  const box = choices($(b, '.l2-g'), opts2, k => { mark(box, truth); done(k === truth, r.w); });
}, solve, 'Un port d\'accès appartient à un VLAN et n\'étiquette rien. Un trunk étiquette tout, sauf son VLAN natif.');

// ------------------------------------------------------------------ 3. élection du spanning tree
// mini-solveur : racine = plus petit (priorité, MAC) ; coût vers la racine ; port désigné par segment
function elect(sc) {
  const bid = n => String(sc.n[n].p).padStart(5, '0') + sc.n[n].m.replace(/\./g, '');
  const names = Object.keys(sc.n); const root = names.slice().sort((a, b) => bid(a) < bid(b) ? -1 : 1)[0];
  const dist = {}; names.forEach(n => { dist[n] = n === root ? 0 : Infinity; });
  for (let it = 0; it < names.length; it++) for (const [a, b, c] of sc.l) { if (dist[a] + c < dist[b]) dist[b] = dist[a] + c; if (dist[b] + c < dist[a]) dist[a] = dist[b] + c; }
  const rp = {};
  for (const n of names) { if (n === root) continue; let best = null; sc.l.forEach(([a, b, c], k) => { for (const [me, him] of [[a, b], [b, a]]) if (me === n) { const v = [dist[him] + c, bid(him), k]; if (!best || v[0] < best[0] || (v[0] === best[0] && v[1] < best[1])) best = v.concat([k, me === a ? 0 : 1]); } }); rp[n] = best; }
  // port bloqué : sur chaque lien, l'extrémité qui n'est ni port racine ni désignée
  const blocked = [];
  sc.l.forEach(([a, b], k) => {
    const isRp = (n, side) => rp[n] && rp[n][3] === k && rp[n][4] === side;
    if (isRp(a, 0) || isRp(b, 1)) return;
    const va = [dist[a], bid(a)], vb = [dist[b], bid(b)]; const aDes = va[0] < vb[0] || (va[0] === vb[0] && va[1] < vb[1]);
    blocked.push({ k, side: aDes ? 1 : 0 });
  });
  return { root, blocked, dist };
}
const ELECT = [
  { t: 'Trois commutateurs aux priorités d\'usine, liens 10 Gbit/s (coût 2).', n: { 'sw-coeur01': { p: 32778, m: '7c21.0e4a.c100', x: 140, y: 50 }, 'sw-coeur02': { p: 32778, m: '7c21.0e4a.d200', x: 500, y: 50 }, 'sw-acces01': { p: 32778, m: '70d3.79e2.1500', x: 320, y: 175 } }, l: [['sw-coeur01', 'sw-coeur02', 2], ['sw-coeur01', 'sw-acces01', 2], ['sw-coeur02', 'sw-acces01', 2]], w: 'Priorités égales : la plus petite MAC gagne, 70d3… est plus petit que 7c21…. Le vieux commutateur d\'accès devient racine : c\'est le piège des priorités par défaut.' },
  { t: 'Même triangle, mais sw-coeur01 a reçu spanning-tree vlan 10 root primary.', n: { 'sw-coeur01': { p: 24586, m: '7c21.0e4a.c100', x: 140, y: 50 }, 'sw-coeur02': { p: 32778, m: '7c21.0e4a.d200', x: 500, y: 50 }, 'sw-acces01': { p: 32778, m: '70d3.79e2.1500', x: 320, y: 175 } }, l: [['sw-coeur01', 'sw-coeur02', 2], ['sw-coeur01', 'sw-acces01', 2], ['sw-coeur02', 'sw-acces01', 2]], w: 'sw-coeur01 est racine (24586). sw-coeur02 et sw-acces01 sont à coût 2 ; sur leur lien commun, à coût égal, c\'est l\'identifiant du pont qui départage : 70d3… (sw-acces01) gagne la désignation, le port de sw-coeur02 est bloqué.' },
  { t: 'Un lien d\'accès en 1 Gbit/s (coût 4) et un en 10 Gbit/s (coût 2).', n: { 'sw-coeur01': { p: 24586, m: '7c21.0e4a.c100', x: 140, y: 50 }, 'sw-coeur02': { p: 28682, m: '7c21.0e4a.d200', x: 500, y: 50 }, 'sw-acces02': { p: 32778, m: '70d3.79e2.a000', x: 320, y: 175 } }, l: [['sw-coeur01', 'sw-coeur02', 2], ['sw-coeur01', 'sw-acces02', 4], ['sw-coeur02', 'sw-acces02', 2]], w: 'Racine sw-coeur01. sw-acces02 atteint la racine en 4 par le lien direct ou en 2 + 2 = 4 via sw-coeur02 : égalité de coût, on compare alors l\'identifiant de l\'émetteur. sw-coeur01 (la racine elle-même, 24586) l\'emporte sur sw-coeur02 (28682) : port racine vers sw-coeur01, et le port de sw-acces02 vers sw-coeur02 est bloqué.' },
  { t: 'Le stade : un anneau de quatre commutateurs.', n: { 'sw-stade01': { p: 24616, m: '7c21.0e4b.0700', x: 320, y: 40 }, 'sw-tribune-n': { p: 32808, m: '70d3.79e3.1100', x: 120, y: 120 }, 'sw-tribune-s': { p: 32808, m: '70d3.79e3.2200', x: 520, y: 120 }, 'sw-evenement': { p: 32808, m: '00a3.d1f2.0400', x: 320, y: 190 } }, l: [['sw-stade01', 'sw-tribune-n', 2], ['sw-stade01', 'sw-tribune-s', 2], ['sw-tribune-n', 'sw-evenement', 4], ['sw-tribune-s', 'sw-evenement', 4]], w: 'Racine sw-stade01 (24616). Les tribunes sont à 2, sw-evenement à 6 par l\'une ou l\'autre. Égalité : il choisit le voisin au plus petit identifiant, sw-tribune-n (70d3…11). Son port vers sw-tribune-s est bloqué.' },
];
G.GAMES.l2Elect = (el, opts = {}, solve = () => {}) => K.rounds(el, ELECT, (b, sc, done) => {
  const res = elect(sc); let pickR = null, pickP = null;
  const ends = []; sc.l.forEach(([a, bb, c], k) => { const A = sc.n[a], B = sc.n[bb]; ends.push({ k, side: 0, x: A.x + (B.x - A.x) * .24, y: A.y + (B.y - A.y) * .24, of: a }); ends.push({ k, side: 1, x: A.x + (B.x - A.x) * .76, y: A.y + (B.y - A.y) * .76, of: bb }); });
  const draw = () => {
    let s = '';
    sc.l.forEach(([a, bb, c]) => { const A = sc.n[a], B = sc.n[bb]; s += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" class="l2-gl"/><text x="${(A.x + B.x) / 2}" y="${(A.y + B.y) / 2 - 7}" class="l2-gc">coût ${c}</text>`; });
    ends.forEach((e, i) => { s += `<g class="l2-pt ${pickP === i ? 'on' : ''}" data-p="${i}" tabindex="0" role="button" aria-label="Port de ${e.of} sur le lien ${e.k + 1}" aria-pressed="${pickP === i}"><circle cx="${e.x}" cy="${e.y}" r="9"/></g>`; });
    for (const [n, v] of Object.entries(sc.n)) s += `<g class="l2-nd ${pickR === n ? 'on' : ''}" data-n="${n}" tabindex="0" role="button" aria-label="${n}, priorité ${v.p}" aria-pressed="${pickR === n}"><rect x="${v.x - 72}" y="${v.y - 17}" width="144" height="34" rx="8"/><text x="${v.x}" y="${v.y - 2}">${n}</text><text x="${v.x}" y="${v.y + 11}" class="l2-gs">${v.p} · ${v.m}</text></g>`;
    $(b, 'svg').innerHTML = s;
  };
  b.innerHTML = `<div class="l2-g"><p>${esc(sc.t)}</p><p>1. Clique la <b>racine</b>. 2. Clique le <b>port bloqué</b> (petit rond au bout d'un lien). 3. Valide.</p><svg viewBox="0 0 640 220" class="l2-gsvg" role="group" aria-label="Topologie à analyser"></svg><div class="l2-row"><button type="button" class="btn l2-ok" disabled>Valider</button></div></div>`;
  const ok = $(b, '.l2-ok'); const upd = () => { ok.disabled = !(pickR && pickP != null); draw(); };
  const act = t => { if (b.dataset.lock) return; const n = t.closest('[data-n]'), p = t.closest('[data-p]'); if (n) pickR = n.dataset.n; if (p) pickP = +p.dataset.p; upd(); };
  $(b, 'svg').addEventListener('click', e => act(e.target));
  $(b, 'svg').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(e.target); } });
  ok.addEventListener('click', () => {
    if (b.dataset.lock) return; b.dataset.lock = 1; ok.disabled = true;
    const e = ends[pickP]; const good = pickR === res.root && res.blocked.some(x => x.k === e.k && x.side === e.side);
    const bl = res.blocked.map(x => ends.find(z => z.k === x.k && z.side === x.side).of).join(', ');
    done(good, `Racine : <b>${res.root}</b> ; port bloqué : côté <b>${bl}</b>. ${sc.w}`);
  });
  draw();
}, solve, 'Plus petit identifiant de pont = racine. Puis, sur chaque lien, le côté le plus proche de la racine est désigné ; ce qui reste est bloqué.');

// ------------------------------------------------------------------ 4. négociation DTP et EtherChannel
function dtpRes(a, b) {
  const op = (x, y) => { if (x.m === 'access') return 'access'; if (x.m === 'trunk') return 'trunk'; const sends = z => z.m === 'desirable' || z.m === 'auto' || (z.m === 'trunk' && !z.ng); if (x.m === 'desirable') return (y.m === 'desirable' || y.m === 'auto' || (y.m === 'trunk' && !y.ng)) ? 'trunk' : 'access'; return (y.m === 'desirable' || (y.m === 'trunk' && !y.ng)) && sends(y) ? 'trunk' : 'access'; };
  const A = op(a, b), B = op(b, a); return A === B ? (A === 'trunk' ? 0 : 1) : 2;
}
function ecRes(a, b) {
  if (a === 'on' || b === 'on') return a === b ? 0 : 2;
  const lacp = x => x === 'active' || x === 'passive'; if (lacp(a) !== lacp(b)) return 1;
  if (lacp(a)) return a === 'active' || b === 'active' ? 0 : 1;
  return a === 'desirable' || b === 'desirable' ? 0 : 1;
}
const NEGO = [
  { k: 'dtp', a: { m: 'auto' }, b: { m: 'auto' }, w: 'Deux ports dynamic auto attendent chacun une proposition : personne ne propose, le lien reste en accès (VLAN 1). C\'est le réglage d\'usine des Catalyst 9000 : un trunk ne naît jamais par hasard… ni quand on l\'attend.' },
  { k: 'dtp', a: { m: 'desirable' }, b: { m: 'auto' }, w: 'desirable propose, auto accepte : trunk. C\'est aussi ce qu\'exploite un poste qui simule DTP pour obtenir un trunk (« switch spoofing ») : d\'où les ports d\'accès en mode access statique.' },
  { k: 'dtp', a: { m: 'trunk', ng: true }, b: { m: 'auto' }, w: 'nonegotiate coupe DTP : le côté auto n\'entend aucune proposition et reste en accès, tandis que l\'autre côté est trunk. Résultat incohérent : il faut forcer le trunk des deux côtés.' },
  { k: 'dtp', a: { m: 'trunk', ng: true }, b: { m: 'trunk', ng: true }, w: 'Trunk forcé des deux côtés, sans DTP : la configuration recommandée entre commutateurs, explicite et sans négociation.' },
  { k: 'ec', a: 'passive', b: 'passive', w: 'LACP passif répond mais n\'initie jamais : deux passifs se taisent, les ports restent indépendants (I) et le spanning tree en bloque un.' },
  { k: 'ec', a: 'active', b: 'passive', w: 'Un côté actif suffit : il envoie des LACPDU, le passif répond, l\'agrégat se forme (P).' },
  { k: 'ec', a: 'on', b: 'active', w: 'on n\'émet aucun LACPDU : le côté LACP reste en ports indépendants, le côté on agrège aveuglément. EtherChannel guard détecte la boucle potentielle et met les membres du côté on en err-disabled (channel-misconfig).' },
  { k: 'ec', a: 'desirable', b: 'active', w: 'PAgP (Cisco) d\'un côté, LACP (802.3ad) de l\'autre : deux protocoles différents ne s\'entendent pas, aucun agrégat. Les ports restent indépendants.' },
];
G.GAMES.l2Nego = (el, opts = {}, solve = () => {}) => K.rounds(el, NEGO.filter(r => !opts.k || r.k === opts.k), (b, r, done) => {
  const dt = r.k === 'dtp';
  const fm = x => dt ? `switchport mode ${x.m === 'auto' || x.m === 'desirable' ? 'dynamic ' + x.m : x.m}${x.ng ? ' + nonegotiate' : ''}` : `channel-group 1 mode ${x}`;
  const truth = dt ? dtpRes(r.a, r.b) : ecRes(r.a, r.b);
  b.innerHTML = `<div class="l2-g"><div class="l2-flow"><span class="l2-box">Côté A : ${code(fm(r.a))}</span><span class="l2-arw" aria-hidden="true">↔</span><span class="l2-box">Côté B : ${code(fm(r.b))}</span></div><p>${dt ? 'Quel est l\'état opérationnel du lien ?' : 'Que montre show etherchannel summary ?'}</p></div>`;
  const opts2 = dt ? ['Trunk des deux côtés', 'Accès des deux côtés', 'Incohérent : trunk d\'un côté, accès de l\'autre'] : ['Agrégat formé, membres en (P)', 'Pas d\'agrégat : membres indépendants (I)', 'Membres du côté on en err-disabled'];
  const box = choices($(b, '.l2-g'), opts2, k => { mark(box, truth); done(k === truth, r.w); });
}, solve, 'DTP négocie le trunk, LACP (ou PAgP) négocie l\'agrégat. Dans les deux cas, il faut qu\'au moins un côté parle.');

// ------------------------------------------------------------------ 5. triage des ports err-disabled
const ERR_R = [
  { log: ['%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port GigabitEthernet1/0/20 with BPDU Guard enabled. Disabling port.', '%PM-4-ERR_DISABLE: bpduguard error detected on Gi1/0/20, putting Gi1/0/20 in err-disable state'], c: 0, a: 1, w: 'Une BPDU est arrivée sur un port de poste : un commutateur y est branché. On retire la cause (le câble, le mini-commutateur) avant de relancer le port par shutdown puis no shutdown.' },
  { log: ['%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address 0050.56aa.0102 on port GigabitEthernet1/0/5.', '%PM-4-ERR_DISABLE: psecure-violation error detected on Gi1/0/5, putting Gi1/0/5 in err-disable state'], c: 1, a: 0, w: 'Une adresse MAC de trop sur un port limité, en violation shutdown. Si le matériel a légitimement changé (PC remplacé), on efface l\'adresse sticky (clear port-security sticky interface) puis on relance le port.' },
  { log: ['%UDLD-4-UDLD_PORT_DISABLED: UDLD disabled interface Te1/1/3, aggressive mode failure detected', '%PM-4-ERR_DISABLE: udld error detected on Te1/1/3, putting Te1/1/3 in err-disable state'], c: 2, a: 2, w: 'UDLD agressif a vu un lien qui ne fonctionne que dans un sens. Le relancer ne sert à rien tant que la fibre ou l\'optique n\'est pas changée : sinon le spanning tree peut ouvrir une boucle.' },
  { log: ['%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of Po1 Te1/1/7', '%PM-4-ERR_DISABLE: channel-misconfig (STP) error detected on Po1, putting Te1/1/7 in err-disable state'], c: 3, a: 3, w: 'Un côté en mode on, l\'autre qui ne s\'agrège pas : EtherChannel guard coupe le côté on. On aligne les deux côtés (LACP actif partout), puis on relance.' },
];
const CAUSES = ['Un commutateur branché sur un port PortFast', 'Une adresse MAC non autorisée', 'Un lien unidirectionnel', 'Une agrégation incohérente'];
const ACTIONS = ['Effacer l\'adresse apprise si le changement est légitime, puis shutdown / no shutdown', 'Débrancher l\'équipement fautif, puis shutdown / no shutdown', 'Faire remplacer l\'optique ou la fibre avant toute relance', 'Aligner les modes channel-group des deux côtés, puis relancer'];
G.GAMES.l2Errdis = (el, opts = {}, solve = () => {}) => K.rounds(el, ERR_R, (b, r, done) => {
  b.innerHTML = `<div class="l2-g"><pre class="l2-log">${r.log.map(esc).join('\n')}</pre><div class="l2-sel"><label>Cause <select class="l2-c"><option value="">Choisir…</option>${CAUSES.map((x, k) => `<option value="${k}">${esc(x)}</option>`).join('')}</select></label><label>Première action <select class="l2-a"><option value="">Choisir…</option>${ACTIONS.map((x, k) => `<option value="${k}">${esc(x)}</option>`).join('')}</select></label><button type="button" class="btn l2-ok" disabled>Valider</button></div></div>`;
  const sc = $(b, '.l2-c'), sa = $(b, '.l2-a'), ok = $(b, '.l2-ok');
  const upd = () => { ok.disabled = !(sc.value && sa.value) || !!b.dataset.lock; };
  sc.addEventListener('change', upd); sa.addEventListener('change', upd);
  ok.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; sc.disabled = sa.disabled = ok.disabled = true; const good = +sc.value === r.c && +sa.value === r.a; done(good, `<b>${esc(CAUSES[r.c])}</b> → ${esc(ACTIONS[r.a])}. ${r.w}`); });
}, solve, 'Un port err-disabled n\'est pas en panne : le commutateur s\'est protégé. Lis la raison, traite la cause, puis seulement relance.');
})(typeof window !== 'undefined' ? window : globalThis);

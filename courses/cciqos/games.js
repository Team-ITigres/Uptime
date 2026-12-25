/* Uptime — cours CCIQOS : mini-jeux propres au cours. Les réponses sont calculées par le modèle de sim.js (en-tête visible,
   classe, débit d'un appel, étiquette à chaque étape) et les sorties viennent de la CLI simulée, jamais d'un texte recopié. */
(function (G) {
'use strict';
const K = G.GAMEKIT, Q = G.CQOS, ENG = Q.CLI, A = Q.api, esc = K.esc, C = Q.CFG, W = G.GAMES;
const { WAN, LAN, MPL, GUEST } = Q;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const code = s => `<code class="cq-mono">${esc(s)}</code>`;
const fr = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
const NM = v => Q.dscpName(v).toUpperCase() + ' (' + v + ')';
let uid = 0;
function choices(b, opts, onPick) {
  const box = document.createElement('div'); box.className = 'cq-ch'; box.setAttribute('role', 'group');
  opts.forEach((o, k) => { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn cq-opt'; bt.dataset.k = k; bt.innerHTML = o; bt.addEventListener('click', () => { if (box.dataset.lock) return; box.dataset.lock = 1; $$(box, 'button').forEach(x => { x.disabled = true; }); bt.classList.add('cq-picked'); onPick(k); }); box.appendChild(bt); });
  b.appendChild(box); return box;
}
const mark = (box, k) => { const x = $$(box, 'button')[k]; x.classList.remove('cq-picked'); x.classList.add('cq-good'); };
// champ de saisie validé une seule fois
function field(b, label, ph, ans, check, why, done) {
  const id = 'cqf' + (++uid), d = document.createElement('div'); d.className = 'cq-row';
  d.innerHTML = `<label for="${id}">${label}</label><input id="${id}" class="cq-num" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}" data-ans="${esc(String(ans))}"><button type="button" class="btn cq-ok">Valider</button>`;
  b.appendChild(d); const inp = $(d, 'input'), bt = $(d, 'button');
  const go = () => { const v = inp.value.trim(); if (!v || inp.disabled) return; inp.disabled = bt.disabled = true; const ok = check(v); inp.classList.add(ok ? 'cq-good' : 'cq-picked'); done(ok, (ok ? '' : `Réponse : <b>${esc(String(ans).replace('.', ','))}</b>. `) + why); };
  bt.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}
const numOf = v => { const m = String(v).toLowerCase().replace(/[\s  ]/g, '').replace(',', '.').match(/^(\d+(?:\.\d+)?)(kbit\/s)?$/); return m ? +m[1] : NaN; };

// sortie réelle d'une commande sur un réseau donné ; pre : commandes tapées avant
Q.sortie = (net, dev, cmd, pre) => { const L = Q.createLab({ net }), S = ENG.session(L, dev); ENG.exec(S, 'enable'); (pre || []).forEach(x => ENG.exec(S, x)); return (ENG.exec(S, cmd).out || '').replace(/^\n+|\s+$/g, ''); };

// ------------------------------------------------------------------ 1. lire une sortie : cliquer la ligne qui répond
/* rounds = [{ p, out: texte | fonction, cut: [regexp de début, regexp de fin], a: regexp ou rang (négatif : depuis la fin), seul ou en liste, w }] */
const linesOf = r => { let l = (typeof r.out === 'function' ? r.out() : r.out).split('\n'); if (r.cut) { const i = l.findIndex(x => r.cut[0].test(x)), j = r.cut[1] ? l.findIndex((x, k) => k > i && r.cut[1].test(x)) : -1; l = l.slice(Math.max(0, i), j < 0 ? undefined : j); } while (l.length && !l[l.length - 1].trim()) l.pop(); return l; };
const goodOf = (r, l) => [].concat(r.a).map(re => typeof re === 'number' ? (re < 0 ? l.length + re : re) : l.findIndex(x => re.test(x)));
Q.linesOf = linesOf; Q.goodOf = goodOf;
W.cqLire = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds, (b, r, done) => {
  const lines = linesOf(r), good = goodOf(r, lines);
  b.innerHTML = `<div class="cq-g"><p>${r.p}</p><div class="cq-out" role="group" aria-label="Sortie de commande : choisis une ligne">${lines.map((l, k) => l.trim() ? `<button type="button" class="cq-ln" data-k="${k}"><code>${esc(l)}</code></button>` : '<span class="cq-ln cq-void"> </span>').join('')}</div></div>`;
  const box = $(b, '.cq-out'); box.dataset.a = good[0];
  box.addEventListener('click', e => { const t = e.target.closest('button.cq-ln'); if (!t || box.dataset.lock) return; box.dataset.lock = 1; const k = +t.dataset.k; $$(box, 'button').forEach(x => { x.disabled = true; if (good.includes(+x.dataset.k)) x.classList.add('cq-good'); }); if (!good.includes(k)) t.classList.add('cq-picked'); done(good.includes(k), r.w); });
}, solve, opts.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------------ 2. quel en-tête le routeur lit-il ? (moteur de classification)
const F = Q.FLOWS;
const VUE = {
  famille: { titre: 'sortie d\'un routeur, aucun tunnel', cfg: `ip access-list extended ACL-ERP
 permit tcp host 10.10.20.25 eq 443 any
class-map match-any VOIX
 match ip dscp ef
class-map match-any ERP
 match access-group name ACL-ERP
class-map match-any FOND
 match dscp cs1
class-map match-any LE-RESTE-V6
 match protocol ipv6
policy-map SORTIE
 class VOIX
  priority 1000
 class ERP
  bandwidth remaining percent 40
 class FOND
  bandwidth remaining percent 5
 class LE-RESTE-V6
  bandwidth remaining percent 10`, stage: 'phy', rounds: [
    { f: 'VL4', d: 46, t: 'Un appel en <b>IPv4</b>, marqué EF', w: '<code>match ip dscp ef</code> : la famille est la bonne, l\'étiquette aussi.' },
    { f: 'VL6', d: 46, t: 'Un appel en <b>IPv6</b>, marqué EF', w: 'Le petit mot <code>ip</code> limite le critère à l\'IPv4. L\'appel descend jusqu\'à la classe qui ramasse tout l\'IPv6, avec 10 % du reste et aucune priorité.' },
    { f: 'EL6', d: 18, t: 'L\'<b>ERP en IPv6</b>, marqué AF21', w: 'Une ACL IPv4 ne dit pas « non » à un paquet IPv6 : elle ne le regarde même pas. Il faudrait une seconde liste, écrite avec <code>ipv6 access-list</code>.' },
    { f: 'BL', d: 8, t: 'Une <b>sauvegarde en IPv6</b>, marquée CS1', w: '<code>match dscp cs1</code>, sans <code>ip</code>, vaut pour les deux familles : le champ Traffic Class d\'IPv6 porte le même DSCP.' }] },
  tunnel: { titre: 'sortie physique, après GRE et IPsec', cfg: `ip access-list extended VERS-LYON
 permit ip any 10.69.0.0 0.0.255.255
class-map match-any LYON
 match access-group name VERS-LYON
class-map match-any TUNNELS
 match protocol ipsec
class-map match-any VOIX
 match dscp ef
policy-map SORTIE
 class LYON
  bandwidth remaining percent 40
 class VOIX
  priority 1000
 class TUNNELS
  bandwidth remaining percent 30`, stage: 'phy', rounds: [
    { f: 'NL', d: 0, enc: 1, t: 'Une page web vers 10.69.60.45, <b>DSCP 0</b>, chiffrée dans le tunnel', w: 'L\'adresse de destination visible est celle de l\'autre bout du tunnel, 198.51.100.2. La liste vise 10.69.0.0/16 : elle ne voit rien. Il reste un paquet ESP.' },
    { f: 'VL4', d: 46, enc: 1, t: 'Un appel vers 10.69.110.31, <b>EF</b>, chiffré dans le tunnel', w: 'Les adresses sont cachées, mais le DSCP a été recopié dehors. VOIX le reconnaît, avant TUNNELS dans l\'ordre de la politique.' },
    { f: 'NL', d: 0, enc: 1, pre: 1, t: 'La même page web, <b>DSCP 0</b>, avec <code>qos pre-classify</code> sur le tunnel', w: 'Le routeur a gardé une copie de l\'en-tête intérieur pour la politique de sortie. L\'adresse 10.69.60.45 redevient lisible, ici et ici seulement.' },
    { f: 'VL4', d: 46, enc: 1, pre: 1, t: 'Un appel <b>EF</b> vers Lyon, chiffré, avec <code>qos pre-classify</code>', w: 'Piège d\'ordre : la destination est de nouveau lisible, donc LYON l\'attrape avant VOIX. Rendre un en-tête visible peut changer la classe de tout le monde.' }] },
  coeur: { titre: 'sortie d\'un PE vers le cœur MPLS', cfg: `class-map match-any A
 match dscp ef
class-map match-any B
 match mpls experimental topmost 5
class-map match-any C
 match mpls experimental topmost 4
class-map match-any D
 match protocol ipv6
policy-map COEUR
 class A
  bandwidth remaining percent 20
 class B
  priority percent 10
 class C
  bandwidth remaining percent 30
 class D
  bandwidth remaining percent 20`, stage: 'core', rounds: [
    { f: 'VL4', d: 46, mpls: 1, t: 'Un appel IPv4, <b>EF</b>, sans politique d\'entrée', w: 'EF vaut 101110 : les trois premiers bits, 101, donnent EXP 5. La classe A cherche un DSCP, et l\'en-tête IP est derrière l\'étiquette.' },
    { f: 'KR', d: 40, mpls: 1, t: 'Une caméra, <b>CS5</b>, sans politique d\'entrée', w: 'CS5 vaut 101000 : même EXP que la voix ! Trois bits ne séparent pas EF de CS5. C\'est la raison d\'être d\'une politique d\'imposition.' },
    { f: 'KR', d: 40, mpls: 1, exp: 4, t: 'La même caméra, avec <code>set mpls experimental imposition 4</code> à l\'entrée du PE', w: 'Le PE d\'entrée a choisi EXP 4 au lieu de la copie. Le DSCP CS5, lui, n\'a pas bougé sous l\'étiquette.' },
    { f: 'YL', d: 8, mpls: 1, t: 'Une vidéo en <b>IPv6</b>, CS1', w: 'EXP 1, que personne ne cherche. Et la classe D ne voit pas d\'IPv6 : pour le cœur, ce n\'est qu\'une étiquette. Un avantage, d\'ailleurs : dans le cœur, les deux familles se traitent sans une ligne de plus.' }] },
};
const vueLab = set => { const L = Q.createLab({ net: { devs: ['rt-siege'], ios: { 'rt-siege': VUE[set].cfg } } }); return L.D['rt-siege']; };
const vueTruth = (d, r, stage) => {
  const it = { f: F[r.f], d: r.d }; if (r.enc) Object.assign(it, { enc: 'gre-ipsec', ts: Q.SITE.siege.wan, td: Q.SITE.lyon.wan, od: r.d, pre: !!r.pre }); if (r.mpls) Object.assign(it, { mpls: true, exp: r.exp == null ? r.d >> 3 : r.exp });
  const pm = Object.values(d.pmaps)[0]; return Q.polClasses(pm).map(c => c.name).indexOf(Q.firstClass(d, pm, Q.view(it, stage)).name);
};
Q.VUE = VUE;
W.cqVue = (el, opts = {}, solve = () => {}) => {
  const st = VUE[opts.set || 'famille'], d = vueLab(opts.set || 'famille'), names = Q.polClasses(Object.values(d.pmaps)[0]).map(c => c.name);
  K.rounds(el, st.rounds, (b, r, done) => {
    const truth = vueTruth(d, r, st.stage);
    b.innerHTML = `<div class="cq-g"><pre class="cq-cfg">${esc(st.cfg)}</pre><p>${r.t}. Quelle classe le prend ?</p></div>`;
    const box = choices($(b, '.cq-g'), names.map(code), k => { mark(box, truth); done(k === truth, r.w); }); box.dataset.a = truth;
  }, solve, `Endroit : ${st.titre}. Demande-toi d'abord ce qui est lisible, ensuite seulement l'ordre des classes.`);
};

// ------------------------------------------------------------------ 3. dimensionner la voix, deux familles, plusieurs enveloppes
const EN = { gre: 'dans GRE', 'gre-ipsec': 'dans GRE et IPsec', mpls: 'dans MPLS' };
const VX = {
  nu: [
    { q: 'Un appel G.711 en IPv6, sans tunnel, trame Ethernet comprise (18 octets). Un appel IPv4 : 87,2 kbit/s. L\'en-tête IPv6 fait 20 octets de plus, 50 paquets par seconde.', n4: 0, n6: 1, w: '20 octets × 8 × 50 = 8 kbit/s de plus : 87,2 + 8 = 95,2. Retiens l\'écart : <b>8 kbit/s par appel</b>.' },
    { q: 'Nantes : 4 appels en IPv4 et 4 en IPv6, sans tunnel. Quel débit pour la voix ?', n4: 4, n6: 4, w: '4 × 87,2 + 4 × 95,2 = 729,6 kbit/s. Une priorité de 700, calculée du temps de l\'IPv4, serait déjà trop courte.' },
    { q: 'Un site de 15 appels passe entièrement d\'IPv4 en IPv6. De combien de kbit/s la file prioritaire doit-elle grandir ?', diff: 15, w: '15 × 8 = 120 kbit/s. Rien n\'a changé côté téléphones, et pourtant la voix se met à perdre : voilà une migration IPv6 qui se prépare aussi dans la QoS.' }],
  tunnel: [
    { q: '12 appels G.711 en IPv4 vers Lyon, dans GRE et IPsec. Quel débit à la sortie physique ?', n4: 12, n6: 0, enc: 'gre-ipsec', w: '12 × 111,2 = 1 334,4 kbit/s. Sans tunnel, c\'était 1 046,4 : la protection coûte 27 %.' },
    { q: '6 appels en IPv4 et 6 en IPv6, dans GRE et IPsec.', n4: 6, n6: 6, enc: 'gre-ipsec', w: '6 × 111,2 + 6 × 119,2 = 1 382,4 kbit/s. Chaque famille a son prix, et les deux partagent la même file.' },
    { q: 'La file prioritaire vaut 1 500 kbit/s, tout est chiffré. Combien d\'appels IPv6 au maximum ?', max: 1500, w: '1 500 / 119,2 = 12,6 : douze appels, pas treize. Sans tunnel, on en aurait compté quinze. L\'arrondi se fait toujours vers le bas.' }],
};
const vxAns = r => r.diff ? Math.round(r.diff * (Q.callKbps('g711', 6) - Q.callKbps('g711', 4)) * 10) / 10 : r.max ? Math.floor(r.max / Q.callKbps('g711', 6, 'gre-ipsec')) : Math.round((r.n4 * Q.callKbps('g711', 4, r.enc) + r.n6 * Q.callKbps('g711', 6, r.enc)) * 10) / 10;
Q.VX = VX; Q.vxAns = vxAns;
W.cqVoix = (el, opts = {}, solve = () => {}) => K.rounds(el, VX[opts.set || 'nu'], (b, r, done) => {
  const ans = vxAns(r), e = opts.set === 'tunnel' ? 'gre-ipsec' : null, h = opts.set === 'tunnel' ? `<div class="cq-tiles"><div><b>${fr(Q.callKbps('g711', 4, e))}</b><span>kbit/s par appel IPv4, ${EN[e]}</span></div><div><b>${fr(Q.callKbps('g711', 6, e))}</b><span>kbit/s par appel IPv6, ${EN[e]}</span></div></div>` : '';
  b.innerHTML = `<div class="cq-g">${h}<p>${r.q}</p></div>`;
  field($(b, '.cq-g'), r.max ? 'Appels' : 'kbit/s', 'un nombre', ans, v => r.max ? numOf(v) === ans : Math.abs(numOf(v) - ans) <= Math.max(0.6, ans * 0.005), r.w, done);
}, solve, 'Nombre d\'appels × débit d\'un appel, famille par famille, enveloppe comprise.');

// ------------------------------------------------------------------ 4. l'arbre HQoS : deux curseurs, un réseau qui répond
W.cqArbre = (el, opts = {}, solve = () => {}) => {
  const tun = !!opts.tunnel; let sh = opts.sh || 24, pr = opts.pr || 600, won = false;
  const net = () => ({ devs: ['rt-siege', 'rt-lyon', 'sw-siege'], flows: C.S_L({ VL4: { calls: 8 }, VL6: { calls: 8 } }), ios: Object.assign({ 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\n${C.ENFANT('ENFANT', pr)}\n${C.PARENT.replace('19000000', String(Math.round(sh * 1e6))).replace('WAN-ENFANT', 'ENFANT')}${tun ? '\n' + C.TUN(10, 1, C.LYON) : ''}` }, tun ? { 'rt-lyon': C.TUN(10, 2, C.SIEGE) + '\ncrypto ipsec security-association replay window-size 1024' } : {}) });
  el.innerHTML = `<div class="cq-g"><p>Lyon : contrat de 20 Mbit/s, 8 appels en IPv4 et 8 en IPv6${tun ? ', <b>le tout dans GRE et IPsec</b>' : ', sans tunnel'}. Règle les deux étages jusqu'à ce que les cinq voyants soient verts.</p>
  <label class="cq-sl"><span>Parent : <b class="cq-v1"></b></span><input type="range" class="cq-rg" data-k="sh" min="12" max="26" step="0.5" aria-label="Débit du parent en Mbit/s"></label>
  <label class="cq-sl"><span>Enfant, classe VOIX : <b class="cq-v2"></b></span><input type="range" class="cq-rg" data-k="pr" min="400" max="4000" step="100" aria-label="Priorité de la voix en kbit/s"></label>
  <ul class="cq-lamps" aria-live="polite"></ul><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const L = Q.createLab({ net: net() }), f = id => A.fl(L, id), used = Object.keys(L.F).reduce((s, id) => s + f(id).thr, 0), bl = A.bloat(L, 'siege', 'lyon'), m4 = f('VL4').mos, m6 = f('VL6').mos;
    $(el, '.cq-v1').textContent = `shape average ${Math.round(sh * 1e6)}`; $(el, '.cq-v2').textContent = `priority ${pr}`; $$(el, '.cq-rg').forEach(r => { r.value = r.dataset.k === 'sh' ? sh : pr; });
    const l = [[!bl, bl ? 'File pleine chez l\'opérateur' : 'La file se forme chez toi'], [used >= 17500, `Lien utilisé : ${fr(used / 1000)} Mbit/s sur 20`], [m4 >= 4.2, `Voix IPv4 : MOS ${fr(m4, 2)}`], [m6 >= 4.2, `Voix IPv6 : MOS ${fr(m6, 2)}`], [pr <= 2500, `Priorité : ${Math.round(pr / sh / 10)} % du parent`]];
    $(el, '.cq-lamps').innerHTML = l.map(([y, t]) => `<li class="${y ? 'ok' : 'ko'}"><i aria-hidden="true"></i>${t}</li>`).join('');
    const all = l.every(x => x[0]);
    K.fb(el, all, all ? `<b>Les cinq sont verts.</b> ${tun ? 'La priorité a dû grandir de près de 400 kbit/s par rapport à la version sans tunnel : le trafic utile n\'a pas bougé, son emballage si.' : 'Remarque l\'ordre : tant que le parent dépassait 20 Mbit/s, bouger la priorité ne changeait rien. L\'étage du haut décide si celui du bas existe.'}` : bl ? 'L\'opérateur jette encore : à ce stade, l\'étage du bas ne sert à rien. Commence par le parent.' : used < 17500 ? 'Tu as payé 20 Mbit/s. Un parent trop bas gaspille le reste.' : m4 < 4.2 || m6 < 4.2 ? 'Le parent est bon. La file prioritaire plafonne trop bas pour les seize appels.' : 'Une priorité trop large affame les autres classes dès que quelqu\'un marque trop d\'EF.');
    if (all && !won) { won = true; solve(); }
  };
  $$(el, '.cq-rg').forEach(r => r.addEventListener('input', () => { if (r.dataset.k === 'sh') sh = +r.value; else pr = +r.value; draw(); })); draw();
};

// ------------------------------------------------------------------ 5. le trajet d'une étiquette
const DV = ['rt-siege', 'rt-lyon', 'rt-nantes', 'sw-siege', 'sw-lyon'], DM = ['rt-siege', 'rt-lyon', 'pe-paris', 'pe-lyon', 'sw-siege', 'sw-lyon'];
const TR = {
  tunnel: [
    { id: 'CR', n: 'La visio de Lyon', net: { devs: DV, flows: C.L_S({}), ios: { 'sw-lyon': '', 'rt-lyon': `${C.TUN(10, 2, C.SIEGE)}\n tunnel tos 72`, 'rt-siege': C.TUN(10, 1, C.LYON) } }, cards: [['sw-lyon', '! port 22 : aucune politique'], ['rt-lyon', 'interface Tunnel10\n tunnel tos 72'], ['rt-siege', '! aucune politique']], hops: [['à la sortie de sw-lyon', 'dAcc'], ['sur l\'en-tête extérieur, chez l\'opérateur', 'dWan'], ['à la sortie LAN de rt-siege', 'dDel']], w: '72 / 4 = 18 : <code>tunnel tos 72</code> écrit AF21 sur tous les paquets du tunnel, à l\'extérieur. L\'en-tête intérieur n\'a jamais été touché : AF41 ressort intact.' },
    { id: 'ER6', n: 'L\'atelier, en IPv6', net: { devs: DV, flows: C.L_S({}), ios: { 'sw-lyon': '', 'rt-lyon': `${C.MARQ_LYON.replace('set dscp af21', 'set ip dscp af21')}\n${C.TUN(10, 2, C.SIEGE)}`, 'rt-siege': C.TUN(10, 1, C.LYON) } }, cards: [['rt-lyon, entrée LAN', 'policy-map MARQUAGE-LAN\n class M-ERP\n  set ip dscp af21'], ['rt-lyon, tunnel', 'interface Tunnel10\n tunnel protection ipsec\n  profile AURORA']], hops: [['après l\'entrée de rt-lyon', 'dIn'], ['sur l\'en-tête extérieur', 'dWan'], ['à la sortie LAN de rt-siege', 'dDel']], w: 'La classe a bien reconnu le paquet, le compteur monte. Mais <code>set ip dscp</code> n\'écrit que dans un en-tête IPv4. 0 dedans, donc 0 dehors.' },
    { id: 'VR4', n: 'La voix de Lyon', net: { devs: DV, flows: C.L_S({}), ios: { 'sw-lyon': C.PHONES, 'rt-lyon': C.TUN(10, 2, C.SIEGE), 'rt-siege': `${C.TUN(10, 1, C.LYON)}\npolicy-map PROPRE\n class class-default\n  set dscp default\ninterface GigabitEthernet1\n service-policy input PROPRE` } }, cards: [['sw-lyon, ports 1 à 4', 'trust device cisco-phone'], ['rt-siege, entrée WAN', 'policy-map PROPRE\n class class-default\n  set dscp default\ninterface GigabitEthernet1\n service-policy input PROPRE']], hops: [['à la sortie de sw-lyon', 'dAcc'], ['sur l\'en-tête extérieur, chez l\'opérateur', 'dWan'], ['à la sortie LAN de rt-siege', 'dDel']], w: 'Surprise : PROPRE n\'a rien abîmé. Posée sur l\'interface <b>physique</b>, en entrée, elle écrit sur l\'en-tête extérieur, que la décapsulation jette aussitôt. Sur l\'interface Tunnel, elle aurait tout effacé.' }],
  coeur: [
    { id: 'KR', n: 'La caméra', net: { devs: DM, via: 'mpls', flows: C.L_S({}), ios: { 'sw-lyon': C.PORT_CAMERA } }, cards: [['sw-lyon, port 10', 'set dscp cs5'], ['pe-lyon', '! aucune politique']], hops: [['à la sortie de sw-lyon', 'dAcc'], ['EXP dans le cœur', 'exp', 1], ['à la sortie LAN de rt-siege', 'dDel']], w: 'CS5 = 101000, donc EXP 5 par simple copie. À la sortie du cœur, l\'étiquette MPLS est retirée et le DSCP d\'origine reparaît.' },
    { id: 'KR', n: 'La caméra, second essai', net: { devs: DM, via: 'mpls', flows: C.L_S({}), ios: { 'sw-lyon': C.PORT_CAMERA, 'pe-lyon': 'class-map match-any CAM\n match dscp cs5\npolicy-map ENTREE\n class CAM\n  set mpls experimental imposition 4\ninterface GigabitEthernet2\n service-policy input ENTREE' } }, cards: [['sw-lyon, port 10', 'set dscp cs5'], ['pe-lyon, entrée client', 'class CAM\n  set mpls experimental imposition 4']], hops: [['à la sortie de sw-lyon', 'dAcc'], ['EXP dans le cœur', 'exp', 1], ['à la sortie LAN de rt-siege', 'dDel']], w: 'EXP a changé de valeur, pas le DSCP. Voilà ce que <b>pipe</b> et <b>short pipe</b> ont en commun : l\'opérateur classe comme il veut, le client retrouve ses étiquettes.' },
    { id: 'CR', n: 'La visio', net: { devs: DM, via: 'mpls', flows: C.L_S({}), ios: { 'pe-paris': 'policy-map UNIFORME\n class class-default\n  set dscp cs4\ninterface GigabitEthernet2\n service-policy output UNIFORME' } }, cards: [['pe-lyon', '! aucune politique'], ['pe-paris, sortie client', 'class class-default\n  set dscp cs4']], hops: [['à la sortie de sw-lyon', 'dAcc'], ['EXP dans le cœur', 'exp', 1], ['à la sortie LAN de rt-siege', 'dDel']], w: 'Le PE de sortie a réécrit le DSCP du client. AF41 et CS4 ont pourtant la même precedence : toute classe qui attend AF41 à l\'arrivée restera vide.' }],
};
const trTruth = r => { const f = Q.createLab({ net: r.net }).c.fl[r.id]; return r.hops.map(h => f[h[1]]); };
Q.TR = TR; Q.trTruth = trTruth;
W.cqTrajet = (el, opts = {}, solve = () => {}) => K.rounds(el, TR[opts.set || 'tunnel'], (b, r, done) => {
  const truth = trTruth(r), DS = [0, 18, 32, 34, 40, 46], EX = [0, 2, 3, 4, 5], nm = (k, v) => r.hops[k][2] ? 'EXP ' + v : NM(v);
  b.innerHTML = `<div class="cq-g"><p>${r.n} part marquée <b>${NM(F[r.id].dscp)}</b>. Donne sa valeur à chaque étape.</p><div class="cq-cards">${r.cards.map(([n, t]) => `<div class="cq-card"><b>${n}</b><pre>${esc(t)}</pre></div>`).join('')}</div><div class="cq-asks">${r.hops.map((h, k) => `<label><span><b>${k + 1}.</b> ${h[0]}</span><select data-k="${k}" data-ans="${truth[k]}"><option value="">Choisir…</option>${(h[2] ? EX : DS).map(v => `<option value="${v}">${nm(k, v)}</option>`).join('')}</select></label>`).join('')}</div><div class="cq-row"><button type="button" class="btn cq-ok" disabled>Valider</button></div></div>`;
  const ss = $$(b, 'select'), bt = $(b, '.cq-ok'); b.addEventListener('change', () => { bt.disabled = ss.some(x => !x.value); });
  bt.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; bt.disabled = true; ss.forEach((x, k) => { x.disabled = true; x.classList.add(+x.value === truth[k] ? 'cq-good' : 'cq-picked'); }); done(ss.every((x, k) => +x.value === truth[k]), `Trajet : <b>${truth.map((v, k) => nm(k, v)).join(', puis ')}</b>. ${r.w}`); });
}, solve, 'Deux en-têtes peuvent coexister. À chaque étape : lequel lit-on, lequel écrit-on ?');

// ------------------------------------------------------------------ 6. l'anti-rejeu face aux files
const WIN = [64, 128, 256, 512, 1024];
const RJ = [
  { pps: 900, q: 45, t: 'Le tunnel de Nantes. La voix double les sauvegardes, qui attendent 45 ms.', w: '900 × 0,045 = 40 paquets doublent la sauvegarde : elle arrive encore dans la fenêtre par défaut. Rien à changer.' },
  { pps: 1700, q: 200, t: 'Le tunnel de Lyon. La file du fond atteint 200 ms.', w: '1 700 × 0,2 = 340 paquets. 256 ne suffit pas, 512 convient. Prendre 1024 marcherait aussi : la question demande la <b>plus petite</b>.' },
  { pps: 2200, q: 650, t: 'Même tunnel, plus chargé. Quelqu\'un a posé <code>queue-limit 1000 packets</code> sur le fond : 650 ms d\'attente.', w: '2 200 × 0,65 = 1 430 : aucune fenêtre ne va jusque-là. Le vrai remède est en amont, chez l\'<b>émetteur</b> : une file plus courte.' },
];
W.cqRejeu = (el, opts = {}, solve = () => {}) => K.rounds(el, RJ, (b, r, done) => {
  const n = Math.round(r.pps * r.q / 1000), i = WIN.findIndex(x => x >= n), truth = i < 0 ? WIN.length : i, X = v => 20 + Math.min(1, v / 1500) * 580;
  b.innerHTML = `<div class="cq-g"><p>${r.t} Le tunnel transporte <b>${r.pps} paquets par seconde</b>.</p><svg viewBox="0 0 620 96" class="cq-svg" role="img" aria-label="Échelle des fenêtres anti-rejeu, de 64 à 1024 paquets"><line x1="20" y1="60" x2="600" y2="60" class="cq-ax"/>${WIN.map(v => `<line x1="${X(v)}" y1="46" x2="${X(v)}" y2="60" class="cq-ax"/><text x="${X(v)}" y="${v === 128 ? 36 : 80}" class="cq-axt">${v}</text>`).join('')}<text x="600" y="22" class="cq-axt cq-r">paquets de retard tolérés</text></svg><p>Combien de paquets doublent celui qui attend ? Choisis la plus petite fenêtre qui n'en refuse aucun.</p></div>`;
  const box = choices($(b, '.cq-g'), [...WIN.map(v => code('window-size ' + v)), 'Aucune : il faut raccourcir la file de l\'émetteur'], k => { mark(box, truth); $(b, 'svg').insertAdjacentHTML('beforeend', `<circle cx="${X(n)}" cy="60" r="7" class="cq-now"/>`); done(k === truth, r.w); }); box.dataset.a = truth;
}, solve, 'Paquets qui doublent = paquets par seconde × attente en secondes.');

// ------------------------------------------------------------------ 7. le bureau du concepteur
W.cqDossier = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let k = 0, good = 0;
  el.innerHTML = `<div class="cq-g"><div class="cq-desk"><div class="cq-docs"><div class="cq-tabs" role="group" aria-label="Documents">${o.docs.map((d, i) => `<button type="button" data-d="${i}" aria-pressed="false">${d.t}</button>`).join('')}</div><div class="cq-doc" tabindex="0"></div></div><div class="cq-dec"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const doc = i => { $(el, '.cq-doc').innerHTML = o.docs[i].b; $$(el, '[data-d]').forEach(b => { const y = +b.dataset.d === i; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  const ask = () => { const r = R[k]; $(el, '.cq-dec').innerHTML = `<p class="cq-steps">Décision ${k + 1} sur ${R.length}</p><p><b>${r.q}</b></p><div class="cq-ch">${r.o.map((t, i) => `<button type="button" class="btn cq-opt" data-i="${i}">${t}</button>`).join('')}</div>`; $(el, '.cq-dec').dataset.a = r.a; K.fb(el, true, 'Relis les documents avant de trancher : une décision validée ne se change plus.'); };
  el.addEventListener('click', e => {
    const d = e.target.closest('[data-d]'), t = e.target.closest('[data-i]'), n = e.target.closest('[data-next]');
    if (d) { doc(+d.dataset.d); return; } if (n) { k++; ask(); return; } if (!t || t.disabled) return;
    const r = R[k], y = +t.dataset.i === r.a; if (y) good++; $$(el, '[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === r.a) x.classList.add('cq-good'); else if (x === t) x.classList.add('cq-picked'); });
    if (k + 1 < R.length) { K.fb(el, y, r.w); $(el, '.cq-dec').insertAdjacentHTML('beforeend', '<div class="cq-row"><button type="button" class="btn" data-next>Décision suivante</button></div>'); } else { K.fb(el, y, `${r.w}<br><b>${good} décision${good > 1 ? 's' : ''} juste${good > 1 ? 's' : ''} sur ${R.length}.</b>`); solve(good / R.length); }
  });
  doc(0); ask();
};

// ------------------------------------------------------------------ 8. terminal guidé, branché sur le simulateur
const word = (a, b) => b.toLowerCase().startsWith(a.toLowerCase()) || (Q.normIf(a) && Q.normIf(a) === Q.normIf(b));
const did = (S, want) => { const t = S.last.trim().split(/\s+/), w = want.split(' '); if (/^do$/i.test(t[0])) t.shift(); return S.good && t.length === w.length && t.every((x, i) => word(x, w[i])); };
const D = (L, d) => L.D[d], pc = (L, d, p, c) => { const x = D(L, d).pmaps[p]; return x ? x.cls.find(y => y.name === c) || {} : {}; }, cm = (L, d, n) => D(L, d).cmaps[n] || { m: [] };
const sh = (cmd, t) => ({ t, h: cmd, ok: (L, S) => did(S, cmd) });
const S1 = C.ENFANT('WAN-ENFANT', 1700), SDW = { name: 'ACL-LAN', map: [['TEMPS-REEL', 0], ['DONNEES', 1], ['DEFAUT', 2], ['FOND', 3]], seq: [{ dscp: [46], cls: 'TEMPS-REEL', queue: 0 }, { dscp: [18, 22, 34, 24], cls: 'DONNEES', queue: 1 }, { dscp: [8], cls: 'FOND', queue: 3 }], def: 2 };
const SDCFG = `class-map match-any TEMPS-REEL
 match qos-group 0
class-map match-any DONNEES
 match qos-group 1
class-map match-any FOND
 match qos-group 3
policy-map QOS-MAP-WAN
 class TEMPS-REEL
  priority percent 15
 class DONNEES
  bandwidth remaining percent 60
 class FOND
  bandwidth remaining percent 10
 class class-default
  bandwidth remaining percent 30
policy-map SHAPE-Gi1
 class class-default
  shape average 19000000
  service-policy QOS-MAP-WAN
interface GigabitEthernet1
 service-policy output SHAPE-Gi1`;
const SDNET = { devs: DV, sdwan: ['rt-siege'], sdacl: { 'rt-siege': SDW }, flows: C.S_L({}), ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${SDCFG}` } };
const NT = Q.clone4 = n => JSON.parse(JSON.stringify(G.LABS[n - 1].net));
const LAB4 = NT(4), LAB5 = NT(5), LAB7 = NT(7), LAB3 = NT(3), LAB6 = NT(6);
const with4 = (extra = '') => { const n = JSON.parse(JSON.stringify(LAB4)); n.ios['rt-siege'] += '\n' + C.PARENT_SITES('WAN-ENFANT') + extra; return n; };
Q.NETS = { lab3: LAB3, lab4: LAB4, lab5: LAB5, lab6: LAB6, lab7: LAB7, with4, sdwan: SDNET, DV, DM,
  fini2: { devs: DV, flows: Object.assign(C.S_L({ VL4: { calls: 8 }, VL6: { calls: 8 } }), C.S_N({ VN: { calls: 6 } })), ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\n${S1}\n${C.SITES_ACL}\n${C.PARENT_SITES('WAN-ENFANT')}` } } };
const SCENES = {
  piste: { dev: 'rt-siege', net: Q.NETS.fini2, steps: [
    sh('show running-config interface gi1', 'Voici rt-siege tel qu\'il sera dans deux semaines. Pars de l\'interface : <code>show running-config interface gi1</code>'), sh('show policy-map WAN-SITES', 'Une politique de sortie, WAN-SITES. Ouvre-la : combien d\'étages, quels débits ?'),
    sh('show class-map SITE-LYON', 'Qu\'est-ce qui fait entrer un paquet dans l\'étage de Lyon ? Affiche cette class-map.'), sh('show ipv6 access-list VERS-LYON-V6', 'Deux listes, une par famille. Regarde les correspondances de la liste IPv6.'), sh('show policy-map interface gi1 output class SITE-LYON', 'Et l\'étage en action, avec ses seuls compteurs.')] },
  port: { dev: 'sw-lyon', net: { devs: DV, flows: C.L_S({ HR: {} }), ios: {} }, steps: [
    sh('show cdp neighbors', 'Avant de croire quelqu\'un, demande qui il est. Quels voisins CDP sur ce commutateur ?'),
    { t: 'Les ports 1 à 4 portent des téléphones. Donne-leur une confiance <b>conditionnelle</b>.', h: 'configure terminal, puis interface range gi1/0/1 - 4, puis trust device cisco-phone', ok: L => [1, 2, 3, 4].every(p => A.port(L, 'sw-lyon', p).tdev) },
    { t: 'La caméra n\'est pas un téléphone. Prépare <code>class-map match-any TOUT</code> (<code>match any</code>) et <code>policy-map PORT-CAMERA</code> qui pose CS5.', h: 'class-map match-any TOUT, puis match any, puis policy-map PORT-CAMERA, puis class TOUT, puis set dscp cs5', ok: L => pc(L, 'sw-lyon', 'PORT-CAMERA', 'TOUT').set === 40 },
    { t: 'Pose-la en entrée du port 10.', h: 'interface gi1/0/10, puis service-policy input PORT-CAMERA', ok: L => A.fl(L, 'KR').dAcc === 40 },
    sh('show policy-map interface gi1/0/10 input', 'Vérifie. Sur Catalyst 9000, la classe compte en paquets et le bloc « QoS Set » dit ce qu\'elle écrit.')] },
  nbar: { dev: 'rt-siege', net: { devs: DV, flows: C.S_L({}), ios: {} }, steps: [
    { t: 'Active la découverte NBAR sur <code>gi2</code>.', h: 'configure terminal, puis interface gi2, puis ip nbar protocol-discovery', ok: L => !!D(L, 'rt-siege').ifs[LAN].nbar }, sh('show ip nbar protocol-discovery interface gi2 top-n 6', 'Les six premiers protocoles. L\'ERP et la navigation se cachent sous un même nom : lequel ?'),
    { t: 'Donne un nom à l\'ERP, d\'après le nom de serveur annoncé dans l\'échange TLS.', h: 'ip nbar custom ERP-AURORA ssl unique-name erp.aurora-sport.fr id 10', ok: L => Object.values(D(L, 'rt-siege').nbarc).some(x => x.name === 'erp.aurora-sport.fr') },
    sh('show ip nbar protocol-discovery interface gi2 top-n 6', 'Relis : l\'ERP s\'est détaché de <code>ssl</code>, dans les deux familles à la fois.'),
    { t: 'Écris la classe, la politique et l\'attache : <code>M-ERP</code>, <code>MARQUAGE-LAN</code>, AF21, en entrée de <code>gi2</code>.', h: 'class-map match-any M-ERP, puis match protocol ERP-AURORA, puis policy-map MARQUAGE-LAN, puis class M-ERP, puis set dscp af21, puis interface gi2, puis service-policy input MARQUAGE-LAN', ok: L => A.fl(L, 'EL4').dIn === 18 && A.fl(L, 'EL6').dIn === 18 },
    sh('show policy-map interface gi2 input', 'La classe compte-t-elle ? Une seule ligne <code>match</code>, deux familles d\'adresses.')] },
  sites: { dev: 'rt-siege', net: { devs: DV, flows: C.S_L({ VL4: { calls: 8 }, VL6: { calls: 8 } }), ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\n${S1}` } }, steps: [
    { t: 'L\'enfant WAN-ENFANT existe. Écris les deux listes de Lyon : <code>VERS-LYON</code> pour 10.69.0.0/16, <code>VERS-LYON-V6</code> pour 2001:db8:69::/48.', h: 'configure terminal, puis ip access-list extended VERS-LYON, puis permit ip any 10.69.0.0 0.0.255.255, puis ipv6 access-list VERS-LYON-V6, puis permit ipv6 any 2001:db8:69::/48', ok: L => ['VERS-LYON', 'VERS-LYON-V6'].every(n => (D(L, 'rt-siege').acls[n] || { rules: [] }).rules.length) },
    { t: 'Une class-map <code>SITE-LYON</code> qui accepte l\'une <b>ou</b> l\'autre.', h: 'class-map match-any SITE-LYON, puis match access-group name VERS-LYON, puis match access-group name VERS-LYON-V6', ok: L => { const x = cm(L, 'rt-siege', 'SITE-LYON'); return !!x.any && x.m.length === 2; } },
    { t: 'L\'étage du site : <code>WAN-SITES</code>, 19 Mbit/s, et l\'enfant à l\'intérieur.', h: 'policy-map WAN-SITES, puis class SITE-LYON, puis shape average 19000000, puis service-policy WAN-ENFANT', ok: L => { const x = pc(L, 'rt-siege', 'WAN-SITES', 'SITE-LYON'); return !!x.shape && x.shape.avg === 19000000 && x.child === 'WAN-ENFANT'; } },
    { t: 'Attache-le en sortie de <code>gi1</code>.', h: 'interface gi1, puis service-policy output WAN-SITES', ok: L => D(L, 'rt-siege').ifs[WAN].sp.out === 'WAN-SITES' }, sh('show policy-map interface gi1 output class SITE-LYON', 'Le parent compte-t-il les deux familles ? <code>drop rate</code> et <code>target shape rate</code> disent s\'il travaille.')] },
  doubles: { dev: 'rt-siege', net: LAB3, steps: [
    sh('show policy-map interface gi1 output | include Class-map|offered', 'Une politique à dix classes en une vingtaine de lignes : <code>show policy-map interface gi1 output | include Class-map|offered</code>'), sh('show running-config | include ip dscp', 'Le mot suspect. Où est-il écrit ?'), sh('show running-config | section class-map', 'Et pour voir toutes les class-maps d\'un bloc : <code>| section class-map</code>'),
    sh('show access-lists', 'Combien de listes portent sur Lyon, et dans quelles familles ? Affiche-les toutes, sans préciser de famille.')] },
  tunnel: { dev: 'rt-siege', net: with4(), steps: [
    sh('show interfaces Tunnel10', 'Le tunnel vers Lyon. Lis la source, la destination et la ligne de protection.'), sh('show policy-map interface gi1 output | include SITE|offered', 'La politique des sites est attachée. Que reçoit chaque étage ? Filtre avec <code>| include SITE|offered</code>'),
    { t: 'Zéro partout : l\'adresse 10.69 est chiffrée. Demande au tunnel de garder une copie de l\'en-tête intérieur.', h: 'configure terminal, puis interface Tunnel10, puis qos pre-classify', ok: L => !!D(L, 'rt-siege').ifs.Tunnel10.pre }, sh('show policy-map interface gi1 output | include SITE|offered', 'Relis : l\'étage de Lyon vit. Nantes, dont le tunnel n\'a pas changé, reste à zéro.'),
    sh('show running-config interface Tunnel10', 'Garde l\'image de la configuration : une ligne de plus, et tout l\'étage des sites existe.')] },
  coeur: { dev: 'pe-paris', net: { devs: DM, via: 'mpls', core: 40000, flows: { VL4: {}, VL6: {}, CL: {}, EL4: {}, EL6: {}, BL: {}, NL: {} }, ios: { 'rt-siege': C.MARQ_SIEGE } }, steps: [
    sh('show mpls interfaces', 'Tu es chez l\'opérateur, sur le PE. Quelle interface parle MPLS ?'),
    { t: 'Trois classes pour le cœur : <code>COEUR-VOIX</code> (EXP 5), <code>COEUR-VISIO</code> (EXP 4), <code>COEUR-ERP</code> (EXP 2).', h: 'configure terminal, puis class-map match-any COEUR-VOIX, puis match mpls experimental topmost 5, puis class-map match-any COEUR-VISIO, puis match mpls experimental topmost 4, puis class-map match-any COEUR-ERP, puis match mpls experimental topmost 2', ok: L => [['COEUR-VOIX', 5], ['COEUR-VISIO', 4], ['COEUR-ERP', 2]].every(([n, v]) => cm(L, 'pe-paris', n).m.some(m => m.t === 'exp' && m.v.includes(v))) },
    { t: 'La politique <code>COEUR</code> : 10 % de priorité pour la voix, 30 % du reste pour la visio, 40 % pour l\'ERP.', h: 'policy-map COEUR, puis class COEUR-VOIX, puis priority percent 10, puis class COEUR-VISIO, puis bandwidth remaining percent 30, puis class COEUR-ERP, puis bandwidth remaining percent 40', ok: L => !!pc(L, 'pe-paris', 'COEUR', 'COEUR-VOIX').prio && !!pc(L, 'pe-paris', 'COEUR', 'COEUR-ERP').bwr },
    { t: 'Attache-la en sortie de <code>gi1</code>, côté cœur.', h: 'interface gi1, puis service-policy output COEUR', ok: L => D(L, 'pe-paris').ifs[WAN].sp.out === 'COEUR' }, sh('show policy-map interface gi1 output class COEUR-VOIX', 'Des paquets, alors que personne n\'a écrit EXP : l\'imposition a recopié les trois premiers bits du DSCP.')] },
  sdwan: { dev: 'rt-siege', net: SDNET, steps: [
    sh('show sdwan running-config', 'Ce routeur est piloté par vManage. La liste d\'accès localisée range chaque DSCP dans une classe, et chaque classe dans une file.'), sh('show policy-map interface gi1 output', 'Côté IOS XE, la même chose se lit en MQC. Repère sur quel critère les classes se fondent.'), sh('show class-map TEMPS-REEL', 'Une seule ligne : <code>qos-group 0</code>. Un numéro interne au routeur, posé à l\'entrée, lu à la sortie.'),
    { t: 'Essaie de modifier cette politique : tape <code>configure terminal</code>.', h: 'configure terminal', ok: (L, S) => /^conf/i.test(S.last.trim()) }, sh('show policy-map interface gi1 output class TEMPS-REEL', 'Refusé : la configuration appartient au template. Il te reste la preuve : la file 0 reçoit-elle la voix ?')] },
  juge: { dev: 'rt-lyon', net: { devs: DV, flows: C.L_S({ GR: {} }), ios: { 'rt-lyon': `${C.MARQ_LYON}\n${C.CLASSES_LYON}\n${C.ENFANT_LYON(1700)}\n${C.PARENT}` } }, steps: [
    { t: 'Les visiteurs entrent par <code>gi4</code>. Écris <code>VISITEURS</code> : dans <code>class-default</code>, 3 Mbit/s conformes marqués CS1, l\'excédent jeté.', h: 'configure terminal, puis policy-map VISITEURS, puis class class-default, puis police cir 3000000 conform-action set-dscp-transmit cs1 exceed-action drop', ok: L => { const p = pc(L, 'rt-lyon', 'VISITEURS', 'class-default').police; return !!p && p.cir === 3000000 && p.conform.v === 8 && p.exceed.a === 'drop'; } },
    { t: 'Attache-la en entrée de <code>gi4</code>.', h: 'interface gi4, puis service-policy input VISITEURS', ok: L => D(L, 'rt-lyon').ifs[GUEST].sp.in === 'VISITEURS' }, sh('show policy-map interface gi4 input', 'Combien passe, combien est jeté <b>avant</b> d\'avoir touché une file ?'),
    sh('show policy-map interface gi1 output class FOND', 'Le survivant arrive en CS1 dans FOND, avec la sauvegarde. Il y est jugé une seconde fois, par une file.')] },
  preuve: { dev: 'rt-lyon', net: LAB7, steps: [
    sh('show policy-map interface gi2 input | include Class-map|packets', 'Une panne est en cours. Première étape : l\'entrée du LAN. Les classes comptent-elles ?'), sh('show policy-map interface gi1 output | include Class-map|offered', 'Deuxième étape : la sortie vers l\'opérateur. Compare.'),
    sh('show running-config interface Tunnel10', 'Entre les deux, il n\'y a que le tunnel. Lis ses lignes.'), sh('ping 10.10.0.1 dscp ef', 'Un paquet EF, fabriqué exprès. Quel temps d\'aller-retour ?'), sh('ping 10.10.0.1', 'Et sans étiquette ? Si les deux temps se ressemblent, la file prioritaire ne sert personne.')] },
};
Object.values(SCENES).forEach(sc => { let conf = false; sc.steps.forEach(st => { if (/^(show|ping)/.test(st.h) && conf) st.h = 'do ' + st.h; if (/configure terminal, /.test(st.h)) conf = true; }); });
W.cqTerm = (el, opts = {}, solve = () => {}) => {
  const sc = SCENES[opts.scene], dn = sc.dev, L = Q.createLab({ net: sc.net }), sess = ENG.session(L, dn), S = { last: '', good: false, step: 0 }, hist = []; let hp = 0;
  el.innerHTML = `<div class="cq-g"><p class="cq-task" aria-live="polite"></p><div class="cq-term"><pre class="cq-scr" aria-live="polite" tabindex="0"></pre><label class="cq-line"><span class="cq-pr"></span><input type="text" class="cq-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande IOS XE"></label></div><div class="cq-row"><button type="button" class="btn ghost cq-hint">Indice</button><span class="cq-steps"></span></div></div>`;
  const scr = $(el, '.cq-scr'), inp = $(el, '.cq-in'), pr = $(el, '.cq-pr'), task = $(el, '.cq-task'), steps = $(el, '.cq-steps');
  const put = t => { if (t) { scr.textContent += t.replace(/\n$/, '') + '\n'; scr.scrollTop = scr.scrollHeight; } }, flush = () => L.R[dn].out.splice(0).forEach(put);
  const draw = () => { pr.textContent = ENG.prompt(sess); const on = S.step < sc.steps.length; steps.textContent = on ? `Étape ${S.step + 1} sur ${sc.steps.length}` : 'Terminé'; task.innerHTML = on ? sc.steps[S.step].t : `<b>C'est fait.</b> ${opts.fin || 'Ces commandes agissent sur le même modèle que les missions.'}`; };
  ENG.exec(sess, 'enable'); flush(); put(`${dn}, IOS XE 17.9. « ? » affiche l'aide, Tab complète.`); draw();
  const run = line => {
    put(ENG.prompt(sess) + line); if (line.trim()) { hist.push(line); hp = hist.length; }
    const r = ENG.exec(sess, line); S.last = line; S.good = !!r.ok; put(r.out); flush(); if (r.ask) put(r.ask);
    let first = true; while (S.step < sc.steps.length && sc.steps[S.step].ok(L, S)) { S.step++; if (first) { first = false; S.last = ''; S.good = false; } } // une commande ne valide qu'une étape de lecture
    draw(); if (S.step >= sc.steps.length && !el.dataset.done) { el.dataset.done = 1; solve(); }
  };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const v = inp.value; inp.value = ''; run(v); }
    else if (e.key === '?') { e.preventDefault(); put(ENG.prompt(sess) + inp.value + '?'); put(ENG.help(sess, inp.value)); }
    else if (e.key === 'Tab' && inp.value) { const c = ENG.complete(sess, inp.value); if (c) { e.preventDefault(); inp.value = c; } }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = Math.max(0, hp - 1); inp.value = hist[hp]; }
    else if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hp = Math.min(hist.length, hp + 1); inp.value = hist[hp] || ''; }
  });
  $(el, '.cq-hint').addEventListener('click', () => { if (S.step < sc.steps.length) { put(`(indice : ${sc.steps[S.step].h})`); inp.focus(); } });
};
Q.SCENES = SCENES;
})(typeof window !== 'undefined' ? window : globalThis);

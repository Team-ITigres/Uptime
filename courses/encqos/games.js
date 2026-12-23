/* Uptime — cours ENCQOS : mini-jeux propres au cours. Les réponses sont calculées par le moteur du simulateur
   (classification, partage, seaux à jetons, profils WRED), jamais lues dans une liste figée. */
(function (G) {
'use strict';
const K = G.GAMEKIT, Q = G.EQOS, ENG = G.ENGINE, esc = K.esc, C = Q.CFG;
const $ = (r, s) => r.querySelector(s);
const code = s => `<code class="eq-mono">${esc(s)}</code>`;
const fr = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',');
let uid = 0;
function choices(b, opts, onPick) {
  const box = document.createElement('div'); box.className = 'eq-ch'; box.setAttribute('role', 'group');
  opts.forEach((o, k) => { const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn eq-opt'; bt.dataset.k = k; bt.innerHTML = o; bt.addEventListener('click', () => { if (box.dataset.lock) return; box.dataset.lock = 1; box.querySelectorAll('button').forEach(x => { x.disabled = true; }); bt.classList.add('eq-picked'); onPick(k); }); box.appendChild(bt); });
  b.appendChild(box); return box;
}
const mark = (box, k) => { const x = box.querySelectorAll('button')[k]; x.classList.remove('eq-picked'); x.classList.add('eq-good'); };
// champ de saisie validé une seule fois ; check(texte) renvoie vrai ou faux
function field(b, label, ph, ans, check, why, done) {
  const id = 'eqf' + (++uid), d = document.createElement('div'); d.className = 'eq-row';
  d.innerHTML = `<label for="${id}">${label}</label><input id="${id}" class="eq-num" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}" data-ans="${esc(String(ans))}"><button type="button" class="btn eq-ok">Valider</button>`;
  b.appendChild(d); const inp = $(d, 'input'), bt = $(d, 'button');
  const go = () => { const v = inp.value.trim(); if (!v || inp.disabled) return; inp.disabled = bt.disabled = true; const ok = check(v); inp.classList.add(ok ? 'eq-good' : 'eq-picked'); done(ok, (ok ? '' : `Réponse : <b>${esc(String(ans))}</b>. `) + why); };
  bt.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}
const numOf = v => { const m = String(v).toLowerCase().replace(/[\s  ]/g, '').replace(',', '.').match(/^(\d+(?:\.\d+)?)(k|m|kbit\/s|mbit\/s|ms)?$/); return m ? +m[1] * (m[2] && m[2][0] === 'm' && m[2] !== 'ms' ? 1000 : 1) : NaN; };

// ------------------------------------------------------------------ 1. DSCP, precedence, octet ToS
const CONV = [
  { q: 'Une class-map contient <code>match dscp af31</code>. Quelle valeur décimale s\'affichera entre parenthèses ?', a: 26, w: 'AFxy = 8x + 2y : 8 × 3 + 2 × 1 = 26. Le premier chiffre choisit la classe, le second la priorité de <b>rejet</b>.' },
  { q: 'AF23 et AF21 ont-ils la même precedence ? Donne celle d\'<b>AF23</b> (22).', a: 2, w: 'La precedence est faite des trois premiers bits : 22 / 8 = 2, reste 6. AF21 (18) donne 2 aussi. Un <code>match precedence 2</code> les reconnaît donc tous les deux, avec CS2.' },
  { q: 'Un ping étendu demande un « Type of service ». Quel octet pour simuler la voix (EF, 46) ?', a: 184, w: 'L\'octet ToS contient le DSCP décalé de deux bits : 46 × 4 = 184. Taper 46 enverrait un DSCP 11.' },
  { q: 'Une capture montre un octet ToS de 104. Quel DSCP décimal ?', a: 26, w: '104 / 4 = 26, donc AF31. Les deux derniers bits sont ceux d\'ECN.' },
  { q: '<code>set precedence 5</code> : quel DSCP décimal porte le paquet ensuite ?', a: 40, w: '5 × 8 = 40, soit CS5. Ce n\'est <b>pas</b> EF (46) : une classe <code>match dscp ef</code> ne reconnaîtra pas ce paquet.' },
  { q: 'CS1 : quelle valeur décimale ?', a: 8, w: 'CSx = 8x. CS1 sert au trafic de fond : avec LE (1), plus récent, c\'est la seule valeur au-dessus de 0 qui demande un service <b>moins bon</b> que le défaut.' },
];
G.GAMES.eqDscp = (el, opts = {}, solve = () => {}) => K.rounds(el, CONV, (b, r, done) => { b.innerHTML = `<div class="eq-g"><p>${r.q}</p></div>`; field($(b, '.eq-g'), 'Valeur', 'un nombre', r.a, v => +v === r.a, r.w, done); }, solve, 'Trois formules suffisent : CSx = 8x, AFxy = 8x + 2y, EF = 46. Et l\'octet ToS vaut DSCP × 4.');

// ------------------------------------------------------------------ 2. dans quelle classe tombe ce paquet ? (moteur de classification)
const PK = { proto: 'tcp', src: '10.10.20.25', sp: 443, dst: '10.60.60.21', dp: 51544, app: 'erp' };
const CSETS = {
  base: { cfg: 'class-map match-any VOIX\n match dscp ef\n match dscp cs5\nclass-map match-all ERP-MARQUE\n match dscp af21\n match access-group name ACL-ERP\nclass-map match-all IMPOSSIBLE\n match dscp cs3\n match dscp af31\npolicy-map SORTIE\n class VOIX\n  priority 1000\n class ERP-MARQUE\n  bandwidth remaining percent 40\n class IMPOSSIBLE\n  bandwidth remaining percent 5\n class class-default\n  fair-queue', acl: 'permit tcp host 10.10.20.25 eq 443 10.60.0.0 0.0.255.255', rounds: [
    { t: 'Un paquet UDP marqué <b>CS5</b>', f: { proto: 'udp', app: 'cam', dscp: 40 }, w: '<code>match-any</code> : une seule ligne vraie suffit, et CS5 en est une.' },
    { t: 'Un paquet du serveur ERP (10.10.20.25, port 443), <b>non marqué</b>', f: { dscp: 0 }, w: '<code>match-all</code> : l\'ACL dit oui, mais le DSCP n\'est pas AF21. Une condition manque, la classe est refusée.' },
    { t: 'Un paquet du serveur ERP, marqué <b>AF21</b>', f: { dscp: 18 }, w: 'Les deux conditions sont vraies à la fois : adresse et marquage.' },
    { t: 'Un paquet de signalisation, marqué <b>CS3</b>', f: { proto: 'udp', app: 'sig', src: '10.10.20.40', sp: 5060, dscp: 24 }, w: 'Pour IMPOSSIBLE, il faudrait être CS3 <b>et</b> AF31 en même temps. Un paquet n\'a qu\'un DSCP : cette classe restera à 0 paquet pour toujours.' }] },
  ordre: { cfg: 'class-map match-any HTTPS\n match access-group name ACL-HTTPS\nclass-map match-any ERP\n match access-group name ACL-ERP\nclass-map match-all PAS-VOIX\n match not dscp ef\n match not dscp cs3\nclass-map match-any VOIX\n match dscp ef\npolicy-map SORTIE\n class HTTPS\n  bandwidth remaining percent 20\n class ERP\n  bandwidth remaining percent 40\n class PAS-VOIX\n  bandwidth remaining percent 10\n class VOIX\n  priority 1000\n class class-default\n  fair-queue', acl: 'permit tcp host 10.10.20.25 eq 443 10.60.0.0 0.0.255.255', acl2: 'permit tcp any eq 443 any', rounds: [
    { t: 'Un paquet du serveur ERP, port 443', f: { dscp: 18 }, w: 'La classe ERP le reconnaîtrait aussi, mais HTTPS est écrite <b>avant</b>. Le routeur lit de haut en bas et s\'arrête à la première qui dit oui. L\'ERP devrait passer en tête.' },
    { t: 'Un paquet de voix, marqué <b>EF</b>', f: { proto: 'udp', app: 'voix', src: '10.10.110.21', sp: 16404, dscp: 46 }, w: 'PAS-VOIX le refuse (il est EF), donc il continue jusqu\'à VOIX. L\'ordre ne gêne pas ici.' },
    { t: 'Un paquet de signalisation, marqué <b>CS3</b>', f: { proto: 'udp', app: 'sig', src: '10.10.20.40', sp: 5060, dscp: 24 }, w: 'PAS-VOIX exige « pas EF » <b>et</b> « pas CS3 » : refusé. VOIX veut EF : refusé. Il reste class-default.' },
    { t: 'Une sauvegarde TCP, port 2500, <b>CS1</b>', f: { app: 'bkp', src: '10.10.20.30', sp: 49822, dp: 2500, dscp: 8 }, w: 'Ni EF ni CS3 : PAS-VOIX l\'accepte. Un <code>match not</code> attrape large, on le place toujours vers la fin.' }] },
  nbar: { cfg: 'class-map match-any APPELS\n match protocol rtp-audio\n match protocol sip\nclass-map match-all METIER\n match protocol attribute business-relevance business-relevant\n match protocol attribute traffic-class bulk-data\nclass-map match-any LOISIRS\n match protocol attribute business-relevance business-irrelevant\nclass-map match-any CHIFFRE\n match protocol ssl\npolicy-map ENTREE\n class APPELS\n  set dscp ef\n class METIER\n  set dscp af11\n class LOISIRS\n  set dscp cs1\n class CHIFFRE\n  set dscp af21', acl: 'permit ip any any', rounds: [
    { t: 'Une vidéo <b>YouTube</b>, en HTTPS', f: { app: 'video', src: '203.0.113.90' }, w: 'NBAR2 nomme l\'application la plus précise : <code>youtube</code>, pas <code>ssl</code>. Son attribut business-relevance vaut business-irrelevant.' },
    { t: 'La synchronisation du catalogue, en <b>rsync</b>', f: { app: 'cat', src: '10.10.20.26', sp: 873 }, w: 'Sur ce routeur, rsync porte business-relevant et bulk-data (à vérifier par <code>show ip nbar protocol-attribute rsync</code>, le protocol pack peut changer) : les deux lignes du match-all sont vraies.' },
    { t: 'La <b>signalisation SIP</b> d\'un appel', f: { proto: 'udp', app: 'sig', src: '10.10.20.40', sp: 5060 }, w: 'APPELS reconnaît <code>sip</code> : la signalisation sera marquée EF comme la voix. C\'est un défaut de conception : elle devrait avoir sa propre classe, en CS3.' },
    { t: 'La navigation d\'un poste vers un site <b>HTTPS inconnu</b>', f: { app: 'nav', src: '203.0.113.80' }, w: 'NBAR ne voit que <code>ssl</code>, l\'enveloppe chiffrée. La navigation hérite donc d\'AF21, le marquage prévu pour l\'ERP : c\'est exactement la panne de la mission 2.' }] },
};
G.GAMES.eqClasse = (el, opts = {}, solve = () => {}) => {
  const st = CSETS[opts.set || 'base'];
  const L = Q.createLab({ net: { devs: ['rt-siege'], ios: { 'rt-siege': `ip access-list extended ACL-ERP\n ${st.acl}\n${st.acl2 ? `ip access-list extended ACL-HTTPS\n ${st.acl2}\n` : ''}${st.cfg}` } } }), d = L.D['rt-siege'], pm = Object.values(d.pmaps)[0], names = Q.polClasses(pm).map(c => c.name);
  const aclTxt = opts.set === 'nbar' ? '' : `ip access-list extended ACL-ERP\n ${st.acl}\n${st.acl2 ? `ip access-list extended ACL-HTTPS\n ${st.acl2}\n` : ''}`;
  K.rounds(el, st.rounds, (b, r, done) => {
    const f = Object.assign({}, PK, r.f), truth = names.indexOf(Q.firstClass(d, pm, f, f.dscp || 0).name);
    b.innerHTML = `<div class="eq-g"><pre class="eq-cfg">${esc(aclTxt + st.cfg)}</pre><p>${r.t} se présente. Quelle classe le prend ?</p></div>`;
    const box = choices($(b, '.eq-g'), names.map(n => code(n)), k => { mark(box, truth); done(k === truth, r.w); });
  }, solve, 'Lis la policy-map de haut en bas. Pour chaque classe : any ou all ? La première qui dit oui gagne.');
};

// ------------------------------------------------------------------ 3. combien de kbit/s, vraiment ?
const PARTS = [
  { sh: 10000000, cls: [['VOIX', { prio: { kbps: 1000 } }], ['DONNEES', { bwr: { pct: 50 } }], ['class-default', { bwr: { pct: 50 } }]], ask: 'DONNEES', w: 'Le reste = 10 000 − 1 000 = 9 000 kbit/s quand la voix remplit sa file. La moitié : 4 500. <code>remaining</code> ne se calcule jamais sur le débit total.' },
  { sh: 20000000, cls: [['VOIX', { prio: { pct: 10 } }], ['VISIO', { bw: { pct: 25 } }], ['class-default', {}]], ask: 'VISIO', w: 'Sans <code>remaining</code>, le pourcentage porte sur le débit de la politique parente : 25 % de 20 000 = 5 000 kbit/s, quoi que fasse la voix.' },
  { sh: 20000000, cls: [['VOIX', { prio: { pct: 10 } }], ['DONNEES', { bwr: { ratio: 4 } }], ['class-default', { bwr: { ratio: 1 } }]], ask: 'DONNEES', w: 'Reste = 20 000 − 2 000 = 18 000. Les ratios se lisent comme des parts : 4 parts sur 5, soit 14 400 kbit/s.' },
  { sh: null, cls: [['VOIX', { prio: { kbps: 2000 } }], ['DONNEES', { bw: { pct: 30 } }], ['class-default', {}]], ask: 'DONNEES', w: 'Pas de shaper parent : la politique est posée sur un port à 1 Gbit/s, et 30 % valent 300 000 kbit/s. Si l\'opérateur n\'en livre que 20 000, cette garantie n\'a aucun sens : il manque un parent.' },
];
G.GAMES.eqParts = (el, opts = {}, solve = () => {}) => K.rounds(el, PARTS, (b, r, done) => {
  const T = (r.sh || 1e9) / 1000, pr = r.cls.reduce((s, [, o]) => s + (o.prio ? o.prio.kbps || T * o.prio.pct / 100 : 0), 0), o = r.cls.find(c => c[0] === r.ask)[1], rat = r.cls.reduce((s, [, x]) => s + (x.bwr && x.bwr.ratio || 0), 0);
  const ans = Math.round(o.bw ? T * o.bw.pct / 100 : (T - pr) * (o.bwr.pct ? o.bwr.pct / 100 : o.bwr.ratio / rat));
  const ln = o => o.prio ? `  priority ${o.prio.kbps || 'percent ' + o.prio.pct}` : o.bw ? `  bandwidth percent ${o.bw.pct}` : o.bwr ? `  bandwidth remaining ${o.bwr.pct ? 'percent ' + o.bwr.pct : 'ratio ' + o.bwr.ratio}` : '  fair-queue';
  b.innerHTML = `<div class="eq-g"><pre class="eq-cfg">${esc(`policy-map ENFANT\n${r.cls.map(([n, x]) => ` class ${n}\n${ln(x)}`).join('\n')}\n${r.sh ? `policy-map PARENT\n class class-default\n  shape average ${r.sh}\n  service-policy ENFANT\ninterface GigabitEthernet0/0/0\n service-policy output PARENT` : 'interface GigabitEthernet0/0/0\n service-policy output ENFANT'}`)}</pre><p>Lien saturé, toutes les classes pleines. Combien de kbit/s pour ${code(r.ask)} ?</p></div>`;
  field($(b, '.eq-g'), 'kbit/s', 'ex. 4500', ans, v => Math.abs(numOf(v) - ans) <= ans * 0.02, r.w, done);
}, solve, 'Deux questions : pour cent de quoi ? Et que prend la file prioritaire d\'abord ?');

// ------------------------------------------------------------------ 4. lecture de sortie : cliquer la ligne qui répond
G.GAMES.eqLire = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds, (b, r, done) => {
  const good = [].concat(r.a), lines = Array.isArray(r.out) ? r.out : r.out.split('\n');
  b.innerHTML = `<div class="eq-g"><p>${r.p}</p><div class="eq-out" role="group" aria-label="Sortie de commande : choisis une ligne">${lines.map((l, k) => l.trim() ? `<button type="button" class="eq-ln" data-k="${k}"><code>${esc(l)}</code></button>` : '<span class="eq-ln eq-void"> </span>').join('')}</div></div>`;
  const box = $(b, '.eq-out');
  box.addEventListener('click', e => { const t = e.target.closest('button.eq-ln'); if (!t || box.dataset.lock) return; box.dataset.lock = 1; const k = +t.dataset.k; box.querySelectorAll('button').forEach(x => { x.disabled = true; if (good.includes(+x.dataset.k)) x.classList.add('eq-good'); }); if (!good.includes(k)) t.classList.add('eq-picked'); done(good.includes(k), r.w); });
}, solve, opts.intro || 'Clique la ligne qui répond à la question. À l\'examen comme en audit, tout est dans la sortie.');

// ------------------------------------------------------------------ 5. seaux à jetons, trois couleurs
// deux vitesses (RFC 2698) : un seau au CIR, un seau au PIR ; une vitesse (RFC 2697) : le trop-plein de Bc remplit Be
function buckets(two, arr) {
  const cir = 1e6, pir = 2e6, bc = 3000, be = 3000; let c = bc, e = be, last = 0;
  return arr.map(([t, sz]) => {
    const dt = (t - last) / 1000; last = t;
    if (two) { c = Math.min(bc, c + dt * cir / 8); e = Math.min(be, e + dt * pir / 8); } else { const add = dt * cir / 8, room = bc - c; c = Math.min(bc, c + add); e = Math.min(be, e + Math.max(0, add - room)); }
    const b0 = Math.floor(c), b1 = Math.floor(e); let col;
    if (two) { if (e < sz) col = 2; else if (c < sz) { col = 1; e -= sz; } else { col = 0; c -= sz; e -= sz; } } else if (c >= sz) { col = 0; c -= sz; } else if (e >= sz) { col = 1; e -= sz; } else col = 2;
    return { col, b0, b1, a0: Math.floor(c), a1: Math.floor(e) };
  });
}
const COL = ['conform', 'exceed', 'violate'];
G.GAMES.eqSeau = (el, opts = {}, solve = () => {}) => {
  const two = opts.mode !== 'un', arr = two ? [[0, 1500], [1, 1500], [2, 1500], [8, 1500], [14, 1500], [40, 1500]] : [[0, 1500], [0, 1500], [1, 1500], [1, 1500], [2, 1500], [16, 1500]], ans = buckets(two, arr); let i = 0, score = 0;
  el.innerHTML = `<div class="eq-g"><p>${code(two ? 'police cir 1000000 bc 3000 pir 2000000 be 3000' : 'police cir 1000000 bc 3000 be 3000')}<br>${two ? 'Deux seaux, deux robinets : Bc gagne 125 octets par milliseconde, Be en gagne 250. Un paquet doit d\'abord tenir dans Be, puis dans Bc.' : 'Deux seaux, un seul robinet : 125 octets par milliseconde. Be ne reçoit que ce qui <b>déborde</b> de Bc.'}</p>
  <div class="eq-bk"><div class="eq-bucket"><i></i><span>Bc</span><b></b></div><div class="eq-bucket eq-b2"><i></i><span>Be</span><b></b></div><p class="eq-pk"></p></div><div class="eq-row eq-cols">${COL.map((c, k) => `<button type="button" class="btn eq-col eq-c${k}" data-v="${k}">${c}</button>`).join('')}</div><ol class="eq-log"></ol><div class="gfb" aria-live="polite"></div></div>`;
  const bars = [...el.querySelectorAll('.eq-bucket i')], vals = [...el.querySelectorAll('.eq-bucket b')], pkt = $(el, '.eq-pk'), log = $(el, '.eq-log');
  const draw = () => { const v = i < arr.length ? [ans[i].b0, ans[i].b1] : [ans[i - 1].a0, ans[i - 1].a1]; bars.forEach((x, k) => { x.style.height = v[k] / 30 + '%'; vals[k].textContent = v[k] + ' o'; }); pkt.innerHTML = i < arr.length ? `Paquet ${i + 1} sur ${arr.length} : <b>${arr[i][1]} octets</b>, t = <b>${arr[i][0]} ms</b>. Les seaux montrent leur niveau à son arrivée.` : 'Terminé.'; };
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-v]'); if (!t || i >= arr.length) return; const a = ans[i], ok = +t.dataset.v === a.col; if (ok) score++;
    log.insertAdjacentHTML('beforeend', `<li class="${ok ? 'eq-lok' : 'eq-lko'}">${arr[i][0]} ms : Bc ${a.b0} o, Be ${a.b1} o, donc <b>${COL[a.col]}</b>${ok ? '' : ` (tu as dit ${COL[+t.dataset.v]})`}</li>`); i++; draw();
    if (i >= arr.length) { $(el, '.eq-cols').hidden = true; K.fb(el, score >= 4, `<b>${score} sur ${arr.length}.</b> ${two ? 'Avec deux vitesses, la couleur du milieu existe <b>en permanence</b> : tout débit entre CIR et PIR est « exceed ». C\'est ce qu\'il faut pour remarquer l\'excédent sans le jeter.' : 'Avec une seule vitesse, « exceed » n\'est qu\'un <b>crédit de rafale</b> : Be se remplit seulement quand le trafic est resté sous le CIR. En surcharge continue, presque tout devient « violate ».'}`); solve(score / arr.length); }
    else K.fb(el, ok, ok ? 'Exact.' : `Non : ${a.col === 0 ? 'Bc contenait assez de jetons.' : a.col === 1 ? 'Bc était trop bas, mais Be suffisait.' : two ? 'Be, le seau du PIR, était trop bas : le reste ne compte plus.' : 'ni Bc ni Be n\'avaient assez de jetons.'}`);
  });
  draw();
};

// ------------------------------------------------------------------ 6. profils WRED
const PROF = { af21: [40, 60, 10], af22: [28, 60, 10], af23: [15, 30, 5] };
const WR = [
  { v: 'af23', q: 12, w: 'Sous le minimum de 15 : rien n\'est jeté. WRED ne fait rien tant que la moyenne reste basse.' },
  { v: 'af23', q: 24, w: 'Entre 15 et 30, la probabilité monte en ligne droite : (24 − 15) / (30 − 15) × 1/5 = 12 %.' },
  { v: 'af21', q: 24, w: 'Même file, même instant, mais le profil d\'AF21 ne commence qu\'à 40 : aucun rejet. Voilà le tri.' },
  { v: 'af23', q: 35, w: 'Au-dessus du maximum, la probabilité ne plafonne pas à 1/5 : elle saute à 100 %. Ces rejets s\'affichent dans la colonne <i>Tail drop</i>.' },
  { v: 'af21', q: 50, w: '(50 − 40) / (60 − 40) × 1/10 = 5 %. À ce niveau, tout AF23 est déjà jeté, et l\'ERP commence à peine à ralentir.' },
];
function wredSvg(sel, q) {
  const X = v => 44 + v * 7.6, Y = p => 176 - p * 148; let s = `<line x1="44" y1="176" x2="592" y2="176" class="eq-ax"/><line x1="44" y1="20" x2="44" y2="176" class="eq-ax"/>`;
  [0, 15, 30, 40, 60].forEach(v => { s += `<text x="${X(v)}" y="194" class="eq-axt">${v}</text>`; }); [[0, '0'], [0.1, '10 %'], [0.2, '20 %'], [1, '100 %']].forEach(([p, t]) => { s += `<text x="38" y="${Y(p) + 4}" class="eq-axt eq-r">${t}</text>`; });
  Object.entries(PROF).filter(([n]) => n !== 'af22').forEach(([n, [a, b, m]]) => { s += `<polyline points="${X(0)},${Y(0)} ${X(a)},${Y(0)} ${X(b)},${Y(1 / m)} ${X(b)},${Y(1)} ${X(70)},${Y(1)}" class="eq-pf eq-${n}${n === sel ? ' on' : ''}"/><text x="${X(b) + 6}" y="${Y(0.55)}" class="eq-pft eq-${n}">${n.toUpperCase()}</text>`; });
  return s + `<line x1="${X(q)}" y1="24" x2="${X(q)}" y2="176" class="eq-now"/><text x="${X(q)}" y="16" class="eq-axt eq-nowt">moyenne ${q}</text>`;
}
G.GAMES.eqWred = (el, opts = {}, solve = () => {}) => K.rounds(el, WR, (b, r, done) => {
  const [min, max, mpd] = PROF[r.v], p = Q.wredP({ min, max, mpd }, r.q) * 100, o = [...new Set([p, 0, 100, 5, 12, 20])].slice(0, 4).sort((x, y) => x - y), truth = o.indexOf(p);
  b.innerHTML = `<div class="eq-g"><svg viewBox="0 0 620 204" class="eq-svg" role="img" aria-label="Probabilité de rejet selon la profondeur moyenne de la file ; moyenne actuelle ${r.q} paquets">${wredSvg(r.v, r.q)}</svg><pre class="eq-cfg">random-detect dscp af21 40 60 10\nrandom-detect dscp af23 15 30 5</pre><p>La file contient en moyenne <b>${r.q} paquets</b>. Quelle est la probabilité de rejet d'un paquet <b>${r.v.toUpperCase()}</b> ?</p></div>`;
  const box = choices($(b, '.eq-g'), o.map(x => `${fr(x, 1)} %`), k => { mark(box, truth); done(k === truth, r.w); });
}, solve, 'Trois zones : sous le minimum, entre les deux, au-dessus du maximum. Repère d\'abord la zone.');

// ------------------------------------------------------------------ 7. Bc, CIR, Tc : la respiration du shaper
const TCG = [{ cir: 19, max: 10, t: 'Le parent d\'Aurora : 19 Mbit/s. Amène Tc à <b>10 ms</b> au plus, sans descendre sous 4 ms.' }, { cir: 50, max: 10, t: 'L\'opérateur passe le contrat à 50 Mbit/s et personne ne touche à Bc. Retrouve un Tc entre 4 et <b>10 ms</b>.' }, { cir: 2, max: 10, t: 'Une agence à 2 Mbit/s, avec le Bc du siège. Remets Tc entre 4 et <b>10 ms</b>.' }];
const BCS = [8000, 15000, 20000, 50000, 100000, 190000, 400000, 500000, 1000000, 1900000];
G.GAMES.eqTc = (el, opts = {}, solve = () => {}) => {
  let i = 0, bc = 9, won = false;
  el.innerHTML = `<div class="eq-g"><p class="eq-tg" aria-live="polite"></p><label class="eq-sl">Bc <b class="eq-bcv"></b><input type="range" min="0" max="${BCS.length - 1}" step="1" class="eq-rg" aria-label="Bc en bits"></label><svg viewBox="0 0 620 120" class="eq-svg" role="img" aria-label="Rafales émises par le shaper sur 100 millisecondes"></svg><pre class="eq-cfg"></pre><p class="eq-tr" aria-live="polite"></p><div class="eq-row"><button type="button" class="btn eq-nx" hidden>Cas suivant</button></div><div class="gfb" aria-live="polite"></div></div>`;
  const rg = $(el, '.eq-rg'), svg = $(el, 'svg'), nx = $(el, '.eq-nx');
  const draw = () => {
    const g = TCG[i], b = BCS[bc], tc = b / g.cir / 1000, on = b / 1e6; rg.value = bc; $(el, '.eq-tg').innerHTML = `<b>Cas ${i + 1} sur ${TCG.length}.</b> ${g.t}`; $(el, '.eq-bcv').textContent = b.toLocaleString('fr-FR') + ' bits';
    let s = '<line x1="20" y1="90" x2="600" y2="90" class="eq-ax"/><text x="20" y="110" class="eq-axt">0</text><text x="600" y="110" class="eq-axt eq-r">100 ms</text><text x="20" y="16" class="eq-axt eq-l">port à 1 Gbit/s : tout ou rien</text>';
    for (let t = 0, n = 0; t < 100 && n < 60; t += Math.max(tc, 1.7), n++) s += `<rect x="${20 + t * 5.8}" y="30" width="${Math.max(2, Math.min(on, 100 - t) * 5.8)}" height="60" class="eq-burst"/>`;
    svg.innerHTML = s; $(el, '.eq-cfg').textContent = `shape average ${g.cir * 1000000} ${b} 0`;
    const ok = tc <= g.max + 0.01 && tc >= 3.99; $(el, '.eq-tr').innerHTML = `Tc = Bc / CIR = <b>${fr(tc, 1)} ms</b>. Sur IOS classique, un paquet de voix attend au pire ${fr(Math.max(0, tc - on), 1)} ms que la rafale suivante parte.`;
    nx.hidden = !ok || i === TCG.length - 1;
    if (ok && i === TCG.length - 1 && !won) { won = true; solve(); }
    K.fb(el, ok, ok ? (won ? '<b>Trois fois juste.</b> Bc n\'est pas une valeur à recopier d\'un site à l\'autre : il se recalcule avec le CIR. Pour 10 ms, Bc = CIR / 100. Un routeur IOS XE afficherait ces trois Bc sans en appliquer aucun : seul le CIR y agit.' : 'Voilà un shaper qui respire court : la voix ne sent rien.') : tc > g.max ? 'Rafales trop espacées : entre deux, même la file prioritaire attend.' : 'Tc minuscule : le routeur se réveille sans cesse et Bc ne contient plus que quelques paquets. Vise au moins 4 ms.');
  };
  rg.addEventListener('input', () => { bc = +rg.value; draw(); }); nx.addEventListener('click', () => { i++; draw(); }); draw();
};

// ------------------------------------------------------------------ 8. terminal guidé, branché sur le simulateur
const word = (a, b) => b.toLowerCase().startsWith(a.toLowerCase()) || (Q.normIf(a) && Q.normIf(a) === Q.normIf(b));
const did = (S, want) => { const t = S.last.trim().split(/\s+/), w = want.split(' '); if (/^do$/i.test(t[0])) t.shift(); return S.good && t.length === w.length && t.every((x, i) => word(x, w[i])); };
const pc = (L, p, c, d = 'rt-siege') => { const x = L.D[d].pmaps[p]; return x ? x.cls.find(y => y.name === c) || {} : {}; };
const cm = (L, n) => L.D['rt-siege'].cmaps[n]; const DV = ['rt-siege', 'rt-log', 'sw-siege', 'sw-log01'];
const sh = (cmd, t) => ({ t, h: cmd, ok: (L, S) => did(S, cmd) });
const SCENES = {
  piste: { net: { devs: DV, flows: C.SIEGE, ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\n${C.ENFANT()}\n${C.PARENT()}` } }, steps: [
    sh('show running-config interface gi0/0/0', 'Tout part de l\'interface : quelle politique, dans quel sens ? Affiche la configuration de <code>gi0/0/0</code>.'), sh('show policy-map WAN-PARENT', 'Une politique <b>output</b>, WAN-PARENT. Ouvre-la.'),
    sh('show policy-map WAN-ENFANT', 'Elle met en forme et imbrique une autre politique. Suis le fil.'), sh('show class-map DONNEES', 'La classe DONNEES a 40 % du reste. Qui a le droit d\'y entrer ?'), sh('show policy-map interface gi0/0/0 output class DONNEES', 'La configuration dit ce qui <b>devrait</b> arriver. Regarde ce qui arrive : les compteurs de cette seule classe.')] },
  classes: { net: { devs: DV, flows: C.SIEGE, ios: { 'rt-siege': 'class-map match-all TELEPHONIE\n match dscp ef\n match dscp cs3' } }, steps: [
    sh('show class-map', 'Une classe TELEPHONIE existe. Affiche les class-maps et repère le mot-clé.'),
    { t: 'EF <b>et</b> CS3 : impossible. Entre en configuration et passe TELEPHONIE en <code>match-any</code> (le même nom, avec l\'autre mot-clé).', h: 'configure terminal, puis class-map match-any TELEPHONIE', ok: L => cm(L, 'TELEPHONIE').any },
    { t: 'Crée une classe VISIO, en <code>match-any</code>, pour AF41 et AF42 sur <b>une seule ligne</b> : plusieurs valeurs sur une ligne se lisent « ou ».', h: 'class-map match-any VISIO, puis match dscp af41 af42', ok: L => { const x = cm(L, 'VISIO'); return !!x && x.m.length === 1 && String(x.m[0].v) === '34,36'; } },
    { t: 'Une classe peut en citer une autre. Crée <code>class-map match-any INTERACTIF</code>, qui reconnaît la classe TELEPHONIE <b>ou</b> la classe VISIO.', h: 'class-map match-any INTERACTIF, puis match class-map TELEPHONIE, puis match class-map VISIO', ok: L => { const x = cm(L, 'INTERACTIF'); return !!x && x.any && ['TELEPHONIE', 'VISIO'].every(n => x.m.some(m => m.t === 'cmap' && m.v === n)); } },
    { t: 'Une ligne à l\'envers : crée <code>class-map match-all HORS-VOIX</code>, qui refuse EF.', h: 'class-map match-all HORS-VOIX, puis match not dscp ef', ok: L => { const x = cm(L, 'HORS-VOIX'); return !!x && !x.any && x.m.some(m => m.neg && m.t === 'dscp'); } }, sh('show class-map', 'Relis l\'ensemble. Depuis la configuration, une commande show s\'écrit avec <code>do</code> devant.')] },
  marque: { net: { devs: DV, flows: C.SIEGE, ios: { 'rt-siege': C.ACLS } }, steps: [
    { t: 'Entre en configuration, puis dans <code>gi0/0/1</code>, et active la découverte NBAR.', h: 'configure terminal, puis interface gi0/0/1, puis ip nbar protocol-discovery', ok: L => !!L.D['rt-siege'].ifs[Q.LAN].nbar }, sh('show ip nbar protocol-discovery interface gi0/0/1', 'Qui parle sur ce lien ? Lis le relevé.'), sh('show ip nbar protocol-attribute youtube', 'YouTube y figure sous son nom. Quels sont ses attributs ?'),
    { t: 'Crée <code>class-map match-any M-LOISIRS</code>, fondée sur l\'attribut <code>business-relevance</code>.', h: 'class-map match-any M-LOISIRS, puis match protocol attribute business-relevance business-irrelevant', ok: L => { const x = cm(L, 'M-LOISIRS'); return !!x && x.m.some(m => m.t === 'attr'); } },
    { t: 'Une politique <code>MARQUAGE-LAN</code> : cette classe reçoit CS1.', h: 'policy-map MARQUAGE-LAN, puis class M-LOISIRS, puis set dscp cs1', ok: L => pc(L, 'MARQUAGE-LAN', 'M-LOISIRS').set === 8 },
    { t: 'Applique-la à l\'<b>entrée</b> de <code>gi0/0/1</code>.', h: 'interface gi0/0/1, puis service-policy input MARQUAGE-LAN', ok: L => L.D['rt-siege'].ifs[Q.LAN].sp.in === 'MARQUAGE-LAN' }, sh('show policy-map interface gi0/0/1 input', 'Vérifie : la classe compte des paquets, et le bloc « QoS Set » dit ce qu\'elle écrit.')] },
  files: { net: { devs: DV, flows: C.SIEGE, ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\npolicy-map WAN-ENFANT\n class VOIX\n  bandwidth remaining percent 10\n class VISIO\n  bandwidth remaining percent 25\n${C.PARENT()}` } }, steps: [
    { t: 'La voix n\'a qu\'une part de débit, pas de priorité. Entre dans <code>class VOIX</code> de WAN-ENFANT et essaie <code>priority 1000</code>.', h: 'configure terminal, puis policy-map WAN-ENFANT, puis class VOIX, puis priority 1000', ok: (L, S) => /^\s*prio/i.test(S.last) && !S.good || !!pc(L, 'WAN-ENFANT', 'VOIX').prio },
    { t: 'Refusé : une classe a une part garantie <b>ou</b> la priorité. Retire la part, puis redonne la priorité.', h: 'no bandwidth remaining percent 10, puis priority 1000', ok: L => { const x = pc(L, 'WAN-ENFANT', 'VOIX'); return !!x.prio && !x.bwr; } },
    { t: 'Ajoute DONNEES avec 40 % du reste.', h: 'class DONNEES, puis bandwidth remaining percent 40', ok: L => { const x = pc(L, 'WAN-ENFANT', 'DONNEES'); return !!x.bwr && x.bwr.pct === 40; } }, { t: 'Et le partage équitable entre les flux de <code>class-default</code>.', h: 'class class-default, puis fair-queue', ok: L => !!pc(L, 'WAN-ENFANT', 'class-default').fq },
    sh('show policy-map WAN-ENFANT', 'Relis la politique telle qu\'IOS la résume.'), sh('show policy-map interface gi0/0/0 output class VOIX', 'Puis la voix en action : plafond, rafale, et surtout les rejets au-delà du plafond.')] },
  shape: { net: { devs: DV, flows: C.SIEGE, ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\n${C.ENFANT()}` } }, steps: [
    { t: 'L\'enfant existe, rien n\'est attaché. Écris <code>policy-map WAN-PARENT</code>, avec 19 Mbit/s de mise en forme dans <code>class-default</code>, sans préciser Bc.', h: 'configure terminal, puis policy-map WAN-PARENT, puis class class-default, puis shape average 19000000', ok: L => { const x = pc(L, 'WAN-PARENT', 'class-default'); return !!x.shape && x.shape.avg === 19000000; } },
    { t: 'Imbrique WAN-ENFANT dans cette classe.', h: 'service-policy WAN-ENFANT', ok: L => pc(L, 'WAN-PARENT', 'class-default').child === 'WAN-ENFANT' }, { t: 'Attache le parent en sortie du WAN.', h: 'interface gi0/0/0, puis service-policy output WAN-PARENT', ok: L => L.D['rt-siege'].ifs[Q.WAN].sp.out === 'WAN-PARENT' },
    sh('show policy-map interface gi0/0/0 output', 'Lis la ligne <code>shape (average) cir …, bc …</code>. Quel Bc IOS XE affiche-t-il par défaut ? 76 000 / 19 000 000 = 4 ms.'), { t: 'Écris un Tc de 10 ms, sans crédit de rafale : Bc 190 000, Be 0. IOS XE accepte et affiche ces valeurs, mais son shaper ne les applique pas.', h: 'policy-map WAN-PARENT, puis class class-default, puis shape average 19000000 190000 0', ok: L => { const x = pc(L, 'WAN-PARENT', 'class-default').shape; return !!x && x.bc === 190000 && x.be === 0; } }] },
  police: { net: { devs: DV, flows: Object.assign({ G2: {} }, C.LOG), ios: { 'rt-log': `${C.CLASSES_LOG}\n${C.ENFANT_LOG()}\n${C.PARENT()}` } }, dev: 'rt-log', steps: [
    { t: 'Écris <code>policy-map VISITEURS</code> : dans <code>class-default</code>, un policer à une vitesse, 3 Mbit/s, sans rien d\'autre. Tu tombes dans un sous-mode.', h: 'configure terminal, puis policy-map VISITEURS, puis class class-default, puis police cir 3000000', ok: L => (pc(L, 'VISITEURS', 'class-default', 'rt-log').police || {}).cir === 3000000 }, { t: 'Dans ce sous-mode, le conforme passe et l\'excédent est remarqué CS1 au lieu d\'être jeté.', h: 'conform-action transmit, puis exceed-action set-dscp-transmit cs1', ok: L => { const p = pc(L, 'VISITEURS', 'class-default', 'rt-log').police; return p.exceed.a === 'set-dscp-transmit' && p.exceed.v === 8; } },
    { t: 'Applique la politique en entrée de <code>gi0/0/2</code>.', h: 'interface gi0/0/2, puis service-policy input VISITEURS', ok: L => L.D['rt-log'].ifs['GigabitEthernet0/0/2'].sp.in === 'VISITEURS' }, sh('show policy-map interface gi0/0/2 input', 'Lis les compteurs : beaucoup d\'<i>exceeded</i>, et pourtant « drop rate » nul. Rien n\'est jeté.'),
    { t: 'Ajoute un plafond dur : deux vitesses, CIR 3 Mbit/s, PIR 5 Mbit/s, l\'excédent toujours remarqué CS1.', h: 'policy-map VISITEURS, puis class class-default, puis police cir 3000000 pir 5000000 conform-action transmit exceed-action set-dscp-transmit cs1 violate-action drop', ok: L => { const p = pc(L, 'VISITEURS', 'class-default', 'rt-log').police; return p.pir === 5000000 && p.exceed.v === 8 && p.violate.a === 'drop'; } }, sh('show policy-map interface gi0/0/2 input', 'Trois couleurs maintenant. Relis : seule la troisième jette.')] },
  wred: { net: { devs: DV, flows: Object.assign({}, C.SIEGE, { K1: { nf: 40 } }), ios: { 'rt-siege': `${C.MARQ_SIEGE}\n${C.CLASSES}\n${C.ENFANT()}\n${C.PARENT()}` } }, steps: [
    { t: 'Active WRED fondé sur le DSCP dans <code>class DONNEES</code>, sans rien préciser d\'autre.', h: 'configure terminal, puis policy-map WAN-ENFANT, puis class DONNEES, puis random-detect dscp-based', ok: L => pc(L, 'WAN-ENFANT', 'DONNEES').wred === 'dscp' }, sh('show policy-map interface gi0/0/0 output class DONNEES', 'Quels seuils IOS a-t-il choisis pour AF21 et AF23 ? Lis les colonnes Minimum et Maximum.'),
    { t: 'L\'écart est trop faible. AF23 : de 15 à 30, un paquet sur cinq au maximum.', h: 'random-detect dscp af23 15 30 5', ok: L => String((pc(L, 'WAN-ENFANT', 'DONNEES').wt || {})[22]) === '15,30,5' }, { t: 'AF21 : de 40 à 60, un sur dix.', h: 'random-detect dscp af21 40 60 10', ok: L => String((pc(L, 'WAN-ENFANT', 'DONNEES').wt || {})[18]) === '40,60,10' }, sh('show policy-map interface gi0/0/0 output class DONNEES', 'Relis la table : toute la perte est passée sur la ligne af23.')] },
  acces: { net: { devs: DV, flows: Object.assign({}, C.LOG), ios: { 'sw-log01': 'interface GigabitEthernet1/0/22\n trust device cisco-phone' } }, dev: 'sw-log01', steps: [
    sh('show running-config interface gi1/0/22', 'Le codec de visio est branché ici, et son AF41 disparaît. Affiche la configuration du port.'), { t: 'Ce port attend un téléphone. Retire la confiance conditionnelle.', h: 'configure terminal, puis interface gi1/0/22, puis no trust device', ok: L => !L.D['sw-log01'].ifs['GigabitEthernet1/0/22'].tdev },
    { t: 'La caméra du port 10 marque EF. Prépare la correction : <code>class-map match-any CAMERA</code> avec <code>match any</code>, et <code>policy-map MARQUE-CAMERA</code> qui pose CS5.', h: 'class-map match-any CAMERA, puis match any, puis policy-map MARQUE-CAMERA, puis class CAMERA, puis set dscp cs5', ok: L => pc(L, 'MARQUE-CAMERA', 'CAMERA', 'sw-log01').set === 40 }, { t: 'Applique-la en entrée du port 10.', h: 'interface gi1/0/10, puis service-policy input MARQUE-CAMERA', ok: L => L.D['sw-log01'].ifs['GigabitEthernet1/0/10'].sp.in === 'MARQUE-CAMERA' },
    sh('show policy-map interface gi1/0/10 input', 'Vérifie. Le format est celui du Catalyst 9000 : des paquets par classe, pas de débit.')] },
  auto: { net: { devs: DV, flows: Object.assign({}, C.LOG), ios: { 'sw-log01': '' } }, dev: 'sw-log01', steps: [
    { t: 'Le port 1 porte un téléphone. Demande à AutoQoS de s\'en occuper : une seule commande, sous l\'interface.', h: 'configure terminal, puis interface gi1/0/1, puis auto qos voip cisco-phone', ok: L => !!L.D['sw-log01'].ifs['GigabitEthernet1/0/1'].aq },
    sh('show running-config interface gi1/0/1', 'Une ligne tapée, quatre lignes écrites. Regarde ce port.'), sh('show policy-map AutoQos-4.0-CiscoPhone-Input-Policy', 'Ouvre la politique d\'entrée : trois classes, trois policers. Combien de kbit/s pour la voix d\'un port ?'),
    sh('show class-map AutoQos-4.0-Output-Priority-Queue', 'Qui entrera dans la file prioritaire de sortie ? Affiche la class-map <code>AutoQos-4.0-Output-Priority-Queue</code>.'), sh('show policy-map AutoQos-4.0-Output-Policy', 'Termine par la politique de sortie : une file prioritaire, sept autres. Le compte est bon : huit files.')] },
};
// après « configure terminal », les commandes show de l'indice prennent « do »
Object.values(SCENES).forEach(sc => { let conf = false; sc.steps.forEach(st => { if (/^show/.test(st.h) && conf) st.h = 'do ' + st.h; if (/configure terminal/.test(st.h)) conf = true; }); });
G.GAMES.eqTerm = (el, opts = {}, solve = () => {}) => {
  const sc = SCENES[opts.scene], dn = sc.dev || 'rt-siege', L = Q.createLab({ id: 'demo-' + opts.scene, net: sc.net }), sess = ENG.session(L, dn), S = { sess, last: '', good: false, step: 0 }, hist = []; let hp = 0;
  el.innerHTML = `<div class="eq-g"><p class="eq-task" aria-live="polite"></p><div class="eq-term"><pre class="eq-scr" aria-live="polite" tabindex="0"></pre><label class="eq-line"><span class="eq-pr"></span><input type="text" class="eq-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Commande IOS XE"></label></div><div class="eq-row"><button type="button" class="btn ghost eq-hint">Indice</button><span class="eq-steps"></span></div></div>`;
  const scr = $(el, '.eq-scr'), inp = $(el, '.eq-in'), pr = $(el, '.eq-pr'), task = $(el, '.eq-task'), steps = $(el, '.eq-steps');
  const put = t => { if (t) { scr.textContent += t.replace(/\n$/, '') + '\n'; scr.scrollTop = scr.scrollHeight; } }, flush = () => L.R[dn].out.splice(0).forEach(put);
  const draw = () => { pr.textContent = ENG.prompt(sess); const on = S.step < sc.steps.length; steps.textContent = on ? `Étape ${S.step + 1} sur ${sc.steps.length}` : 'Terminé'; task.innerHTML = on ? sc.steps[S.step].t : `<b>C'est fait.</b> ${opts.fin || 'Ces commandes agissent sur le même modèle que les missions.'}`; };
  ENG.exec(sess, 'enable'); flush(); put(`${dn}, IOS XE 17.12. « ? » affiche l'aide, Tab complète.`); draw();
  const run = line => {
    put(ENG.prompt(sess) + line); if (line.trim()) { hist.push(line); hp = hist.length; }
    const r = ENG.exec(sess, line); S.last = line; S.good = !!r.ok; put(r.out); flush(); if (r.ask) put(r.ask);
    // une même commande ne valide qu'une étape ; les étapes d'état déjà acquises s'enchaînent
    let first = true; while (S.step < sc.steps.length && sc.steps[S.step].ok(L, S)) { S.step++; if (first) { first = false; S.last = ''; S.good = false; } }
    draw(); if (S.step >= sc.steps.length && !el.dataset.done) { el.dataset.done = 1; solve(); }
  };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const v = inp.value; inp.value = ''; run(v); }
    else if (e.key === '?') { e.preventDefault(); put(ENG.prompt(sess) + inp.value + '?'); put(ENG.help(sess, inp.value)); }
    else if (e.key === 'Tab' && inp.value) { const c = ENG.complete(sess, inp.value); if (c) { e.preventDefault(); inp.value = c; } }
    else if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hp = Math.max(0, hp - 1); inp.value = hist[hp]; }
    else if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hp = Math.min(hist.length, hp + 1); inp.value = hist[hp] || ''; }
  });
  $(el, '.eq-hint').addEventListener('click', () => { if (S.step < sc.steps.length) { put(`(indice : ${sc.steps[S.step].h})`); inp.focus(); } });
};
// ------------------------------------------------------------------ 9. le trajet d'un paquet, étiquette après étiquette
const HOPS = ['à la sortie de sw-log01', 'après l\'entrée de rt-log', 'sur le lien opérateur', 'à la sortie LAN de rt-siege'];
const TRAJ = [
  { id: 'VI2', n: 'La visio', sw: 'interface GigabitEthernet1/0/22\n trust device cisco-phone', log: 'policy-map ENTREE\n class M-ERP\n  set dscp af21\ninterface GigabitEthernet0/0/1\n service-policy input ENTREE', w: 'Sans téléphone sur le port, <code>trust device cisco-phone</code> remet le DSCP à 0. Ensuite, plus personne ne le rétablit : ENTREE ne marque que l\'ERP, et class-default n\'a aucune action.' },
  { id: 'C2', n: 'La caméra', sw: 'class-map match-any CAMERA\n match any\npolicy-map PORT-CAMERA\n class CAMERA\n  set dscp cs5\ninterface GigabitEthernet1/0/10\n service-policy input PORT-CAMERA', log: 'class-map match-any VIEUX\n match precedence 5\npolicy-map ENTREE\n class VIEUX\n  set dscp ef\ninterface GigabitEthernet0/0/1\n service-policy input ENTREE', w: 'Le port corrige EF en CS5. Mais <code>match precedence 5</code> reconnaît CS5 aussi bien qu\'EF, et la remet en EF. Une vieille règle par precedence a défait une bonne règle par DSCP.' },
  { id: 'M2', n: 'Une expédition du WMS', sw: '! aucune configuration QoS', log: 'policy-map ENTREE\n class M-ERP\n  set dscp af21\ninterface GigabitEthernet0/0/1\n service-policy input ENTREE', siege: 'policy-map NETTOYAGE\n class class-default\n  set dscp default\ninterface GigabitEthernet0/0/1\n service-policy output NETTOYAGE', w: 'AF21 dès l\'entrée de rt-log, jusqu\'au siège, où une politique de <b>sortie LAN</b> efface tout. Le marquage a rendu son service sur le lien : ici, l\'effacement ne gêne que les équipements situés après.' },
];
G.GAMES.eqTrajet = (el, opts = {}, solve = () => {}) => K.rounds(el, TRAJ, (b, r, done) => {
  const erp = 'ip access-list extended ACL-M\n permit tcp host 10.60.60.21 any\nclass-map match-any M-ERP\n match access-group name ACL-M\n', ios = { 'sw-log01': r.sw.replace(/^!.*/, ''), 'rt-log': erp + r.log }; if (r.siege) ios['rt-siege'] = r.siege;
  const L = Q.createLab({ net: { devs: DV, flows: C.LOG, ios } }), f = L.c.fl[r.id], truth = [f.dAcc, f.dIn, f.dWan, f.dDel], NM = v => Q.dscpName(v).toUpperCase() + ' (' + v + ')', o = [0, 18, 34, 40, 46];
  b.innerHTML = `<div class="eq-g"><p>${r.n} part marquée <b>${NM(L.F[r.id].dscp)}</b>. Donne son étiquette à chaque étape.</p><div class="eq-cards">${[['sw-log01', r.sw], ['rt-log', r.log], ...(r.siege ? [['rt-siege', r.siege]] : [])].map(([n, t]) => `<div class="eq-card"><b>${n}</b><pre>${esc(t)}</pre></div>`).join('')}</div><div class="eq-asks">${HOPS.map((h, k) => `<label><span><b>${k + 1}.</b> ${h}</span><select data-k="${k}" data-ans="${truth[k]}"><option value="">DSCP…</option>${o.map(v => `<option value="${v}">${NM(v)}</option>`).join('')}</select></label>`).join('')}</div><div class="eq-row"><button type="button" class="btn eq-ok" disabled>Valider</button></div></div>`;
  const ss = [...b.querySelectorAll('select')], bt = $(b, '.eq-ok'); b.addEventListener('change', () => { bt.disabled = ss.some(x => !x.value); });
  bt.addEventListener('click', () => { if (b.dataset.lock) return; b.dataset.lock = 1; bt.disabled = true; ss.forEach((x, k) => { x.disabled = true; x.classList.add(+x.value === truth[k] ? 'eq-good' : 'eq-picked'); }); done(ss.every((x, k) => +x.value === truth[k]), `Trajet : <b>${truth.map(NM).join(', puis ')}</b>. ${r.w}`); });
}, solve, 'Une étape à la fois. Pour chacune : qui touche à l\'étiquette ici, et que reçoit-il ?');
Q.SCENES = SCENES; Q.buckets = buckets; Q.CSETS = CSETS;
})(typeof window !== 'undefined' ? window : globalThis);

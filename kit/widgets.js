/* Widgets interactifs du cours */
(function (G) {
'use strict';
const h = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (r, s) => r.querySelector(s);
const ROUTER = (x, y, r = 22, cls = '') => `<g class="rt ${cls}" transform="translate(${x},${y})"><ellipse rx="${r}" ry="${r * .42}" cy="${r * .28}" class="rt-side"/><rect x="${-r}" y="${-r * .14}" width="${r * 2}" height="${r * .42}" class="rt-side"/><ellipse rx="${r}" ry="${r * .42}" cy="${-r * .14}" class="rt-top"/><path class="rt-ar" d="M${-r * .55},${-r * .14}h${r * .36}M${r * .55},${-r * .14}h${-r * .36}M0,${-r * .45}v${r * .18}M0,${r * .17}v${-r * .14}" /></g>`;
const W = {};

// ---------------------------------------------------------------- cost
W.cost = (el, o = {}, solve = () => {}) => {
  const links = [['Serial T1', 1.544], ['FastEthernet', 100], ['GigabitEthernet', 1000], ['10 GigE', 10000], ['40 GigE', 40000], ['100 GigE', 100000]];
  const refs = [100, 1000, 10000, 100000];
  el.innerHTML = `<div class="wbox"><div class="wrow"><span class="wl">Bande passante de référence</span><div class="seg" role="group">${refs.map(r => `<button type="button" data-r="${r}">${r >= 1000 ? r / 1000 + ' Gb/s' : r + ' Mb/s'}</button>`).join('')}</div></div><div class="bars"></div><p class="wnote"></p></div>`;
  const draw = (ref) => {
    el.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', +b.dataset.r === ref));
    const cs = links.map(([n, bw]) => [n, bw, Math.max(1, Math.floor(ref / bw))]);
    const mx = Math.max(...cs.map(c => c[2]));
    $(el, '.bars').innerHTML = cs.map(([n, bw, c]) => `<div class="bar"><span class="bn">${n}<small>${bw >= 1000 ? bw / 1000 + ' Gb/s' : bw + ' Mb/s'}</small></span><span class="bt"><i style="width:${Math.max(2, Math.log10(c + 1) / Math.log10(mx + 1) * 100)}%"></i></span><b>${c}</b></div>`).join('');
    const ties = cs.filter(c => c[2] === 1).length;
    if (ref >= 10000) solve();
    $(el, '.wnote').innerHTML = ties > 1 ? `<b>${ties} types de liens coûtent 1</b> : OSPF ne fait plus la différence entre eux. Monte la référence.` : `Chaque vitesse a désormais un coût distinct. Commande : <code>auto-cost reference-bandwidth ${ref}</code> sur <b>tous</b> les routeurs.`;
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) draw(+b.dataset.r); });
  draw(100);
};

// ---------------------------------------------------------------- hello anatomy
W.hello = (el, o = {}, solve = () => {}) => {
  const F = [
    ['Version', 8, 'Version d\'OSPF : 2 pour IPv4, 3 pour IPv6.', 1], ['Type', 8, 'Type de paquet : 1 = Hello, 2 = DBD, 3 = LSR, 4 = LSU, 5 = LSAck.', 0], ['Longueur du paquet', 16, 'Longueur totale, en-tête compris.', 0],
    ['Router ID', 32, 'RID de l\'émetteur. Doit être différent de celui du récepteur (sinon DUP_RTRID).', 2],
    ['Area ID', 32, 'L\'area de l\'interface émettrice. Un écart déclenche %OSPF-4-ERRRCV mismatched area ID.', 1],
    ['Checksum', 16, 'Contrôle d\'intégrité du paquet.', 0], ['AuType', 16, 'Type d\'authentification : 0 null, 1 clear text, 2 cryptographique.', 1],
    ['Authentication (64 bits)', 32, 'Mot de passe en clair, ou key ID + longueur + numéro de séquence cryptographique (le digest est ajouté en fin de paquet).', 1], ['', 32, '', -1],
    ['Network Mask', 32, 'Masque de l\'interface émettrice. Vérifié sur les réseaux broadcast et NBMA, ignoré en point-to-point.', 1],
    ['Hello Interval', 16, 'Secondes entre deux Hello (10 ou 30 par défaut).', 1], ['Options', 8, 'Capacités : bit E (accepte les externes : 0 en stub), bit N (NSSA), DC, L (LLS)… Un écart E/N empêche l\'adjacence.', 1], ['Rtr Pri', 8, 'Priorité de l\'interface pour l\'élection DR/BDR. Peut différer entre voisins.', 0],
    ['Router Dead Interval', 32, 'Délai sans Hello avant de déclarer le voisin mort.', 1],
    ['Designated Router', 32, 'IP d\'interface du DR selon l\'émetteur (0.0.0.0 si aucun).', 0],
    ['Backup Designated Router', 32, 'IP d\'interface du BDR selon l\'émetteur.', 0],
    ['Neighbor (×n)', 32, 'Router-ID de chaque voisin dont un Hello a été reçu pendant le Dead interval. Se voir dans cette liste fait passer en 2-WAY.', 0],
  ];
  const lbl = ['Information', 'Doit correspondre', 'Doit être unique'];
  el.innerHTML = `<div class="wbox hello"><div class="pk">${F.map((f, i) => f[3] === -1 ? `<div class="fd ghost" style="grid-column:span 32"></div>` : `<button type="button" class="fd m${f[3]}" data-i="${i}" style="grid-column:span ${f[1]}">${h(f[0])}</button>`).join('')}</div><div class="pk-info"><b>Clique sur un champ</b><p>Les champs en rose doivent être identiques des deux côtés pour que l'adjacence se forme.</p></div><div class="leg"><span><i class="m1"></i>doit correspondre</span><span><i class="m2"></i>doit être unique</span><span><i class="m0"></i>information</span></div></div>`;
  el.addEventListener('click', e => { const b = e.target.closest('.fd[data-i]'); if (!b) return; const f = F[+b.dataset.i]; el.querySelectorAll('.fd').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); $(el, '.pk-info').innerHTML = `<b>${h(f[0])}</b> <span class="tag m${f[3]}">${lbl[f[3]]}</span><p>${h(f[2])}</p>`; });
};

// ---------------------------------------------------------------- FSM
W.fsm = (el, o = {}, solve = () => {}) => {
  const ST = ['DOWN', 'INIT', '2-WAY', 'EXSTART', 'EXCHANGE', 'LOADING', 'FULL'];
  const S = [
    { s: [0, 0], t: 'Les deux routeurs viennent d\'activer OSPF. Aucun Hello reçu : état <b>DOWN</b>.' },
    { s: [0, 1], p: [0, 'Hello', 'Voisins vus : aucun'], t: 'R1 envoie un Hello vers 224.0.0.5. R2 le reçoit mais ne se trouve pas dans la liste : R2 passe en <b>INIT</b> pour R1.' },
    { s: [2, 1], p: [1, 'Hello', 'Voisins vus : 1.1.1.1'], t: 'R2 répond avec un Hello qui liste 1.1.1.1. R1 lit son propre RID : communication bidirectionnelle, R1 passe en <b>2-WAY</b>.' },
    { s: [2, 2], p: [0, 'Hello', 'Voisins vus : 2.2.2.2'], t: 'Même chose dans l\'autre sens : les deux sont en <b>2-WAY</b>. Sur un segment broadcast, l\'élection DR/BDR a lieu ici. Deux DROTHER s\'arrêtent à cet état.' },
    { s: [3, 3], p: [2, 'DBD', 'I, M, MS = 1 · seq 5821 / seq 9014'], t: '<b>EXSTART</b> : chacun envoie un DBD vide en se proclamant maître (bits I, M, MS). Le plus haut router-ID, 2.2.2.2, gagne : il est <b>maître</b> et impose le numéro de séquence.' },
    { s: [4, 4], p: [1, 'DBD', 'MS = 1 · seq 9015 · en-têtes de LSA'], t: '<b>EXCHANGE</b> : le maître envoie les en-têtes de ses LSA, l\'esclave répond avec les siens en reprenant la séquence du maître (accusé implicite). La MTU est vérifiée dans ces DBD.' },
    { s: [5, 4], p: [0, 'LSR', 'Demande : LSA 1 de 2.2.2.2, LSA 2 de 10.0.12.2'], t: 'R1 a comparé les en-têtes à sa LSDB : il lui manque des LSA. Il passe en <b>LOADING</b> et les réclame par LSR.' },
    { s: [5, 4], p: [1, 'LSU', 'LSA complets'], t: 'R2 répond avec un LSU contenant les LSA complets.' },
    { s: [6, 6], p: [0, 'LSAck', 'Accusé de réception'], t: 'R1 accuse réception (LSAck). Les LSDB sont identiques : <b>FULL</b>. Les Hello continuent toutes les 10 s ; sans Hello pendant 40 s, retour en DOWN.' },
  ];
  el.innerHTML = `<div class="wbox fsm"><svg viewBox="0 0 640 170" class="fsvg" role="img" aria-label="Échange de paquets entre R1 et R2"><line x1="110" y1="70" x2="530" y2="70" class="fl"/>${ROUTER(80, 70, 26)}${ROUTER(560, 70, 26)}<text x="80" y="122" class="fn">R1 · 1.1.1.1</text><text x="560" y="122" class="fn">R2 · 2.2.2.2</text><g class="pkt" style="opacity:0"><rect x="-46" y="-15" width="92" height="30" rx="15"/><text y="5"></text></g><text x="320" y="44" class="pdet"></text><text x="80" y="150" class="fst"></text><text x="560" y="150" class="fst"></text></svg>
  <div class="track">${[0, 1].map(k => `<div class="trk"><span>R${k + 1}</span>${ST.map((s, i) => `<i data-k="${k}" data-i="${i}">${s}</i>`).join('')}</div>`).join('')}</div>
  <p class="ftxt"></p><div class="ctl"><button type="button" class="btn ghost" data-a="p">Précédent</button><span class="fcount"></span><button type="button" class="btn" data-a="n">Étape suivante</button></div></div>`;
  let i = 0; const pkt = $(el, '.pkt'); const svg = $(el, 'svg');
  const show = (anim) => {
    const st = S[i];
    const sts = svg.querySelectorAll('.fst'); sts[0].textContent = ST[st.s[0]]; sts[1].textContent = ST[st.s[1]];
    el.querySelectorAll('.trk i').forEach(x => { const k = +x.dataset.k, j = +x.dataset.i; x.className = j === st.s[k] ? 'on' : j < st.s[k] ? 'past' : ''; });
    $(el, '.ftxt').innerHTML = st.t; if (i === S.length - 1) solve(); $(el, '.fcount').textContent = `${i + 1} / ${S.length}`;
    $(el, '.pdet').textContent = st.p ? st.p[2] : '';
    if (st.p) {
      $(pkt, 'text').textContent = st.p[1]; pkt.style.opacity = 1;
      const dir = st.p[0]; const from = dir === 1 ? 520 : 120, to = dir === 1 ? 120 : 520;
      if (dir === 2) { pkt.style.transition = 'none'; pkt.setAttribute('transform', `translate(320,70)`); return; }
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!anim || reduce) { pkt.setAttribute('transform', `translate(${to},70)`); return; }
      const t0 = performance.now(), D = 900;
      const step = (t) => { const k = Math.min(1, (t - t0) / D); const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; pkt.setAttribute('transform', `translate(${from + (to - from) * e},70)`); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    } else pkt.style.opacity = 0;
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; i = b.dataset.a === 'n' ? Math.min(S.length - 1, i + 1) : Math.max(0, i - 1); show(b.dataset.a === 'n'); });
  show(false);
};

// ---------------------------------------------------------------- DR election
W.dr = (el, o = {}, solve = () => {}) => {
  const R = [{ n: 'R1', rid: '1.1.1.1', p: 1, on: true }, { n: 'R2', rid: '2.2.2.2', p: 1, on: true }, { n: 'R3', rid: '3.3.3.3', p: 1, on: true }, { n: 'R4', rid: '4.4.4.4', p: 1, on: true }, { n: 'R5', rid: '5.5.5.5', p: 1, on: true }];
  let dr = null, bdr = null; const log = [];
  const ridn = r => r.rid.split('.').reduce((a, b) => a * 256 + +b, 0);
  const better = (a, b) => a.p !== b.p ? a.p > b.p : ridn(a) > ridn(b);
  const best = l => l.reduce((m, x) => !m || better(x, m) ? x : m, null);
  const elect = (fresh) => {
    const elig = R.filter(r => r.on && r.p > 0);
    const ok = n => elig.some(r => r.n === n);
    const pd = dr, pb = bdr;
    if (fresh) { dr = null; bdr = null; }
    if (dr && !ok(dr)) { log.unshift(`${dr} n'est plus éligible : ${bdr && ok(bdr) ? 'le BDR ' + bdr + ' est promu DR' : 'nouvelle élection'}.`); dr = null; }
    if (bdr && !ok(bdr)) bdr = null;
    if (!dr) { if (bdr) { dr = bdr; bdr = null; } else { const b = best(elig); dr = b ? b.n : null; } }
    if (!bdr) { const b = best(elig.filter(r => r.n !== dr)); bdr = b ? b.n : null; }
    if (pd !== dr || pb !== bdr) log.unshift(`Nouvel état : DR ${dr || 'aucun'}, BDR ${bdr || 'aucun'}.`);
    else log.unshift('Aucun changement : l\'élection n\'est pas préemptive.');
    log.length = Math.min(log.length, 5);
  };
  const pos = [[90, 50], [550, 50], [60, 190], [580, 190], [320, 225]];
  const draw = () => {
    const svg = `<svg viewBox="0 0 640 270" class="drsvg" role="img" aria-label="Segment Ethernet avec cinq routeurs">${R.map((r, i) => { const [x, y] = pos[i]; const role = r.n === dr ? 'DR' : r.n === bdr ? 'BDR' : r.on ? 'DROTHER' : 'éteint'; return `<line x1="${x}" y1="${y}" x2="320" y2="126" class="drl ${r.on ? '' : 'off'} ${role === 'DR' || role === 'BDR' ? 'hot' : ''}"/>`; }).join('')}<rect x="270" y="105" width="100" height="42" rx="10" class="sw"/><text x="320" y="131" class="swl">Switch</text>${R.map((r, i) => { const [x, y] = pos[i]; const role = r.n === dr ? 'DR' : r.n === bdr ? 'BDR' : r.on ? 'DROTHER' : 'éteint'; return `<g class="drn ${r.on ? '' : 'off'}">${ROUTER(x, y, 22, role === 'DR' ? 'dr' : role === 'BDR' ? 'bdr' : '')}<text x="${x}" y="${y + 38}" class="fn">${r.n} · prio ${r.p}</text><text x="${x}" y="${y - 26}" class="rolel ${role === 'DR' ? 'dr' : role === 'BDR' ? 'bdr' : ''}">${role}</text></g>`; }).join('')}</svg>`;
    $(el, '.drfig').innerHTML = svg;
    if (o.goal && dr === o.goal) solve();
    $(el, '.drlog').innerHTML = log.map((l, i) => `<li class="${i ? '' : 'new'}">${h(l)}</li>`).join('');
  };
  el.innerHTML = `<div class="wbox dr"><div class="drfig"></div><div class="drctl">${R.map((r, i) => `<div class="drr"><label class="sw-t"><input type="checkbox" data-on="${i}" checked><span>${r.n}</span></label><span class="rid">${r.rid}</span><label class="pr">priorité <input type="number" min="0" max="255" value="1" data-p="${i}" inputmode="numeric"></label></div>`).join('')}</div><div class="ctl"><button type="button" class="btn" data-a="fresh">Redémarrer tout le segment</button></div><ul class="drlog"></ul><p class="wnote">Change une priorité : rien ne bouge tant que le DR et le BDR sont là. Éteins le DR : le BDR est promu. Redémarre tout pour voir l'élection « idéale ».</p></div>`;
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.on != null) { R[+t.dataset.on].on = t.checked; log.unshift(`${R[+t.dataset.on].n} ${t.checked ? 'rejoint le segment (ne préempte pas)' : 'quitte le segment'}.`); elect(false); }
    if (t.dataset.p != null) { const v = Math.max(0, Math.min(255, +t.value || 0)); t.value = v; R[+t.dataset.p].p = v; log.unshift(`${R[+t.dataset.p].n} passe en priorité ${v}.`); elect(false); }
    draw();
  });
  el.addEventListener('click', e => { if (e.target.closest('[data-a=fresh]')) { log.unshift('Tous les routeurs redémarrent en même temps.'); elect(true); draw(); } });
  elect(true); log.length = 0; log.push('Élection initiale : R5 (plus haut RID) DR, R4 BDR.'); draw();
};

// ---------------------------------------------------------------- LSA scope / area types
W.scope = (el, o = {}, solve = () => {}) => {
  const TYPES = ['normal', 'stub', 'totally', 'nssa', 'tnssa'];
  const TN = { normal: 'Normale', stub: 'Stub', totally: 'Totally stubby', nssa: 'NSSA', tnssa: 'Totally NSSA' };
  const TT = o.types || [1, 2, 3, 4, 5, 7]; let lt = TT.includes(3) ? 3 : TT[0], a1 = 'normal', a2 = 'normal'; const seen = new Set();
  const focus = el.dataset.focus === 'areas';
  const calc = () => {
    // returns per area: list of LSA instances {type, by, what}
    const A = { 1: [], 0: [], 2: [] };
    const ty = { 1: a1, 2: a2, 0: 'normal' };
    const stubby = t => t === 'stub' || t === 'totally';
    const nssa = t => t === 'nssa' || t === 'tnssa';
    const noSum = t => t === 'totally' || t === 'tnssa';
    for (const a of [1, 0, 2]) { A[a].push({ t: 1, by: 'Chaque routeur', w: 'liens et coûts' }); A[a].push({ t: 2, by: 'DR de chaque LAN', w: 'segments multi-accès' }); }
    A[0].push({ t: 3, by: 'ABR1', w: 'préfixes de l\'area 1' }, { t: 3, by: 'ABR2', w: 'préfixes de l\'area 2' });
    for (const a of [1, 2]) { const ab = 'ABR' + a; if (noSum(ty[a])) A[a].push({ t: 3, by: ab, w: 'défaut 0.0.0.0/0 uniquement' }); else { A[a].push({ t: 3, by: ab, w: 'préfixes de l\'area 0 et de l\'autre area' }); if (stubby(ty[a])) A[a].push({ t: 3, by: ab, w: 'défaut 0.0.0.0/0' }); } }
    // ASBR0 in area 0 always ; ASBR2 in area 2 (redistributes)
    const asbr2ok = !stubby(a2);
    const ext = [{ by: 'ASBR0', w: 'externes du backbone' }];
    if (asbr2ok && !nssa(a2)) ext.push({ by: 'ASBR2', w: 'externes de l\'area 2' });
    if (nssa(a2)) { A[2].push({ t: 7, by: 'ASBR2', w: 'externes de l\'area 2 (bit P)' }); ext.push({ by: 'ABR2', w: 'traduction des LSA 7 de l\'area 2' }); }
    for (const a of [1, 0, 2]) if (ty[a] === 'normal') ext.forEach(e => A[a].push({ t: 5, ...e }));
    if (!nssa(a2) && asbr2ok) { A[0].push({ t: 4, by: 'ABR2', w: 'joindre ASBR2' }); if (ty[1] === 'normal') A[1].push({ t: 4, by: 'ABR1', w: 'joindre ASBR0 et ASBR2' }); }
    else if (ty[1] === 'normal') A[1].push({ t: 4, by: 'ABR1', w: 'joindre ASBR0' });
    if (ty[2] === 'normal') A[2].push({ t: 4, by: 'ABR2', w: 'joindre ASBR0' });
    if (nssa(a1)) A[1].push({ t: 7, by: '—', w: 'aucun ASBR dans l\'area 1 : vide (sauf défaut configurée)' });
    return { A, ty, asbr2ok };
  };
  const route = (a, r) => { const ty = r.ty[a]; const L = r.A[a]; const codes = new Set(['O']); if (L.some(x => x.t === 3 && !/uniquement/.test(x.w) && !/^défaut/.test(x.w))) codes.add('O IA'); if (L.some(x => x.t === 3 && /défaut/.test(x.w))) codes.add('O*IA'); if (L.some(x => x.t === 5)) codes.add('O E2'); if (L.some(x => x.t === 7 && x.by !== '—')) codes.add('O N2'); return [...codes]; };
  el.innerHTML = `<div class="wbox scope"><div class="wrow">${focus ? '' : `<span class="wl">Type de LSA</span><div class="seg lt">${TT.map(t => `<button type="button" data-t="${t}">Type ${t}</button>`).join('')}</div>`}</div>
  <div class="wrow two" ${o.noAreaSel ? 'hidden' : ''}><label>Area 1 <select data-a="1">${TYPES.map(t => `<option value="${t}">${TN[t]}</option>`).join('')}</select></label><label>Area 2 <select data-a="2">${TYPES.map(t => `<option value="${t}">${TN[t]}</option>`).join('')}</select></label></div>
  <div class="scfig"></div><div class="scout"></div></div>`;
  const draw = () => {
    const r = calc(); seen.add(lt);
    if (o.goalA1 ? a1 === o.goalA1 : seen.size >= Math.min(3, TT.length)) solve();
    el.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', +b.dataset.t === lt));
    const has = a => focus ? false : r.A[a].some(x => x.t === lt && x.by !== '—');
    const X = { 1: [20, 230], 0: [250, 250], 2: [500, 230] };
    const svg = `<svg viewBox="0 0 740 250" role="img" aria-label="Trois areas, deux ABR, deux ASBR">${[1, 0, 2].map(a => `<rect x="${X[a][0]}" y="20" width="${X[a][1]}" height="200" rx="26" class="ar ar${a} ${has(a) ? 'lit' : ''}"/><text x="${X[a][0] + 18}" y="46" class="arl">Area ${a}${a ? ' · ' + TN[r.ty[a]] : ' · backbone'}</text>`).join('')}
    <line x1="120" y1="140" x2="250" y2="140" class="sl"/><line x1="250" y1="140" x2="370" y2="140" class="sl"/><line x1="370" y1="140" x2="500" y2="140" class="sl"/><line x1="500" y1="140" x2="630" y2="140" class="sl"/><line x1="370" y1="140" x2="370" y2="190" class="sl"/>
    ${ROUTER(120, 140, 18)}${ROUTER(250, 140, 18, 'abr')}${ROUTER(370, 140, 18)}${ROUTER(500, 140, 18, 'abr')}${ROUTER(630, 140, 18, r.asbr2ok ? 'asbr' : 'dim')}${ROUTER(370, 195, 14, 'asbr')}
    <text x="120" y="176" class="fn">Interne</text><text x="250" y="176" class="fn">ABR1</text><text x="370" y="112" class="fn">Cœur</text><text x="500" y="176" class="fn">ABR2</text><text x="630" y="176" class="fn">ASBR2${r.asbr2ok ? '' : ' (interdit)'}</text><text x="420" y="199" class="fn sm">ASBR0</text>
    <path d="M655 140h50" class="ext"/><text x="712" y="144" class="fn sm">ext.</text><path d="M384 205l30 22" class="ext"/></svg>`;
    $(el, '.scfig').innerHTML = svg;
    if (focus) {
      $(el, '.scout').innerHTML = `<table class="mx"><thead><tr><th>Area</th>${[1, 2, 3, 4, 5, 7].map(t => `<th>LSA ${t}</th>`).join('')}<th>Codes vus par un routeur interne</th></tr></thead><tbody>${[1, 0, 2].map(a => `<tr><td>Area ${a}</td>${[1, 2, 3, 4, 5, 7].map(t => { const l = r.A[a].filter(x => x.t === t && x.by !== '—'); const only = t === 3 && l.length && l.every(x => /défaut/.test(x.w)); return `<td class="${l.length ? 'y' : 'n'}">${l.length ? (only ? 'défaut' : '✓') : '—'}</td>`; }).join('')}<td><code>${route(a, r).join(' ')}</code></td></tr>`).join('')}</tbody></table>`;
    } else {
      const rows = [1, 0, 2].map(a => { const l = r.A[a].filter(x => x.t === lt && x.by !== '—'); return `<div class="sc-a ${l.length ? 'y' : 'n'}"><b>Area ${a}</b>${l.length ? l.map(x => `<span>${h(x.by)} — ${h(x.w)}</span>`).join('') : '<span>Absent de cette area</span>'}</div>`; }).join('');
      const note = { 1: 'Portée : l\'area. Chaque area a ses propres LSA 1 ; ils ne franchissent jamais un ABR.', 2: 'Portée : l\'area. Un LSA 2 par segment multi-accès ayant un DR avec au moins une adjacence.', 3: 'Régénéré par chaque ABR avec son propre RID : de l\'extérieur, l\'area n\'est plus qu\'une liste de préfixes.', 4: 'Ne sert qu\'à trouver un ASBR situé dans une autre area. Inutile (et absent) là où il n\'y a pas de LSA 5.', 5: 'Inondé dans tout le domaine, sans modification, sauf dans les areas stub et NSSA.', 7: 'N\'existe que dans une NSSA. L\'ABR au plus haut RID le traduit en LSA 5 pour le reste du domaine.' }[lt];
      $(el, '.scout').innerHTML = `<div class="sc-rows">${rows}</div><p class="wnote">${note}</p>`;
    }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { lt = +b.dataset.t; draw(); } });
  el.addEventListener('change', e => { const s = e.target.closest('select'); if (!s) return; if (s.dataset.a === '1') a1 = s.value; else a2 = s.value; draw(); });
  draw();
};

// ---------------------------------------------------------------- SPF
W.spf = (el, o = {}, solve = () => {}) => {
  const N = { A: [80, 140], B: [240, 50], C: [240, 230], D: [420, 50], E: [420, 230], F: [580, 140] };
  const E = [['A', 'B', 2], ['A', 'C', 5], ['B', 'C', 2], ['B', 'D', 4], ['C', 'E', 1], ['D', 'E', 2], ['D', 'F', 3], ['E', 'F', 6]];
  let st = null;
  const init = () => { st = { dist: { A: 0 }, via: { A: [] }, par: {}, done: [], cur: null, last: null }; };
  const nb = n => E.filter(e => e[0] === n || e[1] === n).map(e => [e[0] === n ? e[1] : e[0], e[2], e]);
  const step = () => {
    const cand = Object.keys(st.dist).filter(k => !st.done.includes(k));
    if (!cand.length) return false;
    const v = cand.sort((a, b) => st.dist[a] - st.dist[b] || a.localeCompare(b))[0];
    st.done.push(v); st.cur = v;
    for (const [w, c] of nb(v)) {
      if (st.done.includes(w)) continue;
      const d = st.dist[v] + c;
      const nh = v === 'A' ? [w] : st.via[v];
      if (st.dist[w] === undefined || d < st.dist[w]) { st.dist[w] = d; st.via[w] = nh.slice(); st.par[w] = [v]; }
      else if (d === st.dist[w]) { st.par[w].push(v); nh.forEach(x => { if (!st.via[w].includes(x)) st.via[w].push(x); }); }
    }
    return true;
  };
  el.innerHTML = `<div class="wbox spf"><div class="spfg"><svg viewBox="0 0 660 280" class="spsvg" role="img" aria-label="Graphe à six routeurs, racine A"></svg><div class="sptab"></div></div><div class="ctl"><button type="button" class="btn ghost" data-a="r">Recommencer</button><button type="button" class="btn ghost" data-a="all">Tout calculer</button><button type="button" class="btn" data-a="s">Étape suivante</button></div><p class="wnote">Clique sur le coût d'un lien pour l'augmenter (Maj+clic pour le diminuer). A est la racine.</p></div>`;
  const draw = () => {
    const tree = new Set(); for (const [w, ps] of Object.entries(st.par)) if (st.done.includes(w)) ps.forEach(p => tree.add([p, w].sort().join('')));
    const svg = $(el, 'svg');
    svg.innerHTML = E.map((e, i) => { const [x1, y1] = N[e[0]], [x2, y2] = N[e[1]]; const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; const on = tree.has([e[0], e[1]].sort().join('')); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="se ${on ? 'on' : ''}"/><g class="spc" data-e="${i}" tabindex="0" role="button" aria-label="Coût ${e[0]}-${e[1]} : ${e[2]}"><circle cx="${mx}" cy="${my}" r="15"/><text x="${mx}" y="${my + 5}">${e[2]}</text></g>`; }).join('') +
      Object.entries(N).map(([n, [x, y]]) => { const dn = st.done.includes(n), cu = st.cur === n; const d = st.dist[n]; return `<g class="sn ${dn ? 'done' : d !== undefined ? 'cand' : ''} ${cu ? 'cur' : ''}"><circle cx="${x}" cy="${y}" r="24"/><text x="${x}" y="${y + 6}" class="snl">${n}</text><text x="${x}" y="${y + (y < 140 ? -34 : 46)}" class="snd">${d === undefined ? '∞' : d}</text></g>`; }).join('');
    const cand = Object.keys(st.dist).filter(k => !st.done.includes(k)).sort((a, b) => st.dist[a] - st.dist[b]);
    $(el, '.sptab').innerHTML = `<h5>Arbre (définitif)</h5><table><thead><tr><th>Nœud</th><th>Coût</th><th>Next-hop</th></tr></thead><tbody>${st.done.map(n => `<tr class="${n === st.cur ? 'hl' : ''}"><td>${n}</td><td>${st.dist[n]}</td><td>${n === 'A' ? 'racine' : st.via[n].join(' + ')}</td></tr>`).join('')}</tbody></table><h5>Candidats</h5><table><tbody>${cand.length ? cand.map(n => `<tr><td>${n}</td><td>${st.dist[n]}</td><td>${st.par[n] ? 'via ' + st.par[n].join(', ') : 'racine'}</td></tr>`).join('') : '<tr><td colspan="3" class="mut">—</td></tr>'}</tbody></table>${st.done.length === 6 ? (solve(), '') : ''}${st.done.length === 6 ? '<p class="ok">Terminé. Les next-hops forment la table de routage de A ; un « + » signale de l\'ECMP.</p>' : ''}`;
  };
  el.addEventListener('click', e => {
    const c = e.target.closest('.spc'); if (c) { const ed = E[+c.dataset.e]; ed[2] = Math.max(1, Math.min(20, ed[2] + (e.shiftKey ? -1 : 1))); init(); draw(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'r') init(); else if (b.dataset.a === 's') step(); else while (step());
    draw();
  });
  el.addEventListener('keydown', e => { const c = e.target.closest('.spc'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); c.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: e.shiftKey })); } });
  init(); draw();
};

// ---------------------------------------------------------------- summary calc
W.sum = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="wbox sum"><div class="sumg"><label class="wl" for="sumin">Préfixes à résumer (un par ligne)</label><textarea id="sumin" rows="5" spellcheck="false">172.16.12.0/24\n172.16.13.0/24\n172.16.14.0/24\n172.16.15.0/24</textarea><div class="sumres"></div></div><div class="sumbin"></div></div>`;
  const ip2n = s => s.split('.').reduce((a, b) => a * 256 + (+b), 0);
  const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
  const bin = n => (n >>> 0).toString(2).padStart(32, '0');
  const run = () => {
    const raw = $(el, 'textarea').value.split(/\s+/).filter(Boolean);
    const P = []; const bad = [];
    for (const r of raw) { const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d{1,2})$/.exec(r); if (!m || m[1].split('.').some(x => +x > 255) || +m[2] > 32) { bad.push(r); continue; } const l = +m[2]; const mask = l ? (0xFFFFFFFF << (32 - l)) >>> 0 : 0; P.push({ s: r, p: (ip2n(m[1]) & mask) >>> 0, l }); }
    if (!P.length) { $(el, '.sumres').innerHTML = '<p class="mut">Entre au moins un préfixe au format a.b.c.d/n.</p>'; $(el, '.sumbin').innerHTML = ''; return; }
    const lo = Math.min(...P.map(x => x.p)), hi = Math.max(...P.map(x => x.p + 2 ** (32 - x.l) - 1));
    let L = 0; const bl = bin(lo), bh = bin(hi); while (L < 32 && bl[L] === bh[L]) L++;
    L = Math.min(L, ...P.map(x => x.l));
    const mask = L ? (0xFFFFFFFF << (32 - L)) >>> 0 : 0; const net = (lo & mask) >>> 0;
    const total = 2 ** (32 - L), used = P.reduce((a, x) => a + 2 ** (32 - x.l), 0);
    const waste = total - used;
    $(el, '.sumres').innerHTML = `<div class="big">${n2ip(net)}/${L}</div><p>Masque ${n2ip(mask)} · couvre ${total.toLocaleString('fr-FR')} adresses, ${waste > 0 ? `<b class="warn">dont ${waste.toLocaleString('fr-FR')} hors de tes préfixes</b> (d'où la route Null0)` : 'sans gaspillage'}.</p>${bad.length ? `<p class="warn">Ignorés : ${bad.map(h).join(', ')}</p>` : ''}<div class="cmd"><button class="copy" type="button">Copier</button><pre>! Sur l'ABR (routes internes de l'area X)\narea X range ${n2ip(net)} ${n2ip(mask)}\n! Sur l'ASBR (routes externes)\nsummary-address ${n2ip(net)} ${n2ip(mask)}</pre></div>`;
    $(el, '.sumbin').innerHTML = `<div class="bins">${P.concat([{ s: 'Résumé', p: net, l: L, sum: true }]).map(x => { const b = bin(x.p); return `<div class="bn ${x.sum ? 'sumrow' : ''}"><span class="lab">${h(x.s)}</span><code>${[0, 8, 16, 24].map(o => b.slice(o, o + 8).split('').map((c, j) => `<i class="${o + j < L ? 'c' : ''}">${c}</i>`).join('')).join('<i class="dot">.</i>')}</code></div>`; }).join('')}</div><p class="wnote">Les ${L} premiers bits (en rose) sont communs : c'est la longueur du résumé.</p>`;
  };
  el.addEventListener('input', run); run(); solve();
};

// ---------------------------------------------------------------- E1 vs E2
W.e1e2 = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="wbox e12"><div class="e12g"><svg viewBox="0 0 520 220" role="img" aria-label="Routeur R et deux ASBR"></svg><div class="e12c">
  <label>Coût interne R → ASBR-A <input type="range" min="1" max="60" value="10" data-k="ia"><output></output></label>
  <label>Coût interne R → ASBR-B <input type="range" min="1" max="60" value="40" data-k="ib"><output></output></label>
  <label>Métrique externe A <input type="range" min="1" max="60" value="30" data-k="ea"><output></output></label>
  <label>Métrique externe B <input type="range" min="1" max="60" value="20" data-k="eb"><output></output></label></div></div><div class="e12r"></div></div>`;
  const v = { ia: 10, ib: 40, ea: 30, eb: 20 };
  const draw = () => {
    el.querySelectorAll('input').forEach(i => { i.nextElementSibling.textContent = i.value; });
    const e2 = v.ea !== v.eb ? (v.ea < v.eb ? 'A' : 'B') : v.ia !== v.ib ? (v.ia < v.ib ? 'A' : 'B') : 'AB';
    const t1a = v.ia + v.ea, t1b = v.ib + v.eb; const e1 = t1a !== t1b ? (t1a < t1b ? 'A' : 'B') : 'AB';
    $(el, 'svg').innerHTML = `<line x1="80" y1="110" x2="300" y2="50" class="sl ${e1.includes('A') ? 'e1' : ''} ${e2.includes('A') ? 'e2' : ''}"/><line x1="80" y1="110" x2="300" y2="170" class="sl ${e1.includes('B') ? 'e1' : ''} ${e2.includes('B') ? 'e2' : ''}"/><line x1="300" y1="50" x2="460" y2="110" class="ext"/><line x1="300" y1="170" x2="460" y2="110" class="ext"/>${ROUTER(80, 110, 22)}${ROUTER(300, 50, 20, 'asbr')}${ROUTER(300, 170, 20, 'asbr')}<text x="80" y="150" class="fn">R</text><text x="300" y="88" class="fn">ASBR-A</text><text x="300" y="208" class="fn">ASBR-B</text><text x="190" y="66" class="fn sm">${v.ia}</text><text x="190" y="164" class="fn sm">${v.ib}</text><text x="392" y="66" class="fn sm">ext ${v.ea}</text><text x="392" y="168" class="fn sm">ext ${v.eb}</text><circle cx="470" cy="110" r="22" class="cloud"/><text x="470" y="115" class="fn sm">0/0</text>`;
    if (e1 === 'B' && e2 === 'A') solve();
    const nm = x => x === 'AB' ? 'ECMP A + B' : 'ASBR-' + x;
    $(el, '.e12r').innerHTML = `<div class="e12o e2"><b>En E2</b><span>${nm(e2)}</span><small>métrique affichée ${Math.min(v.ea, v.eb)}${v.ea === v.eb ? `, départage par coût interne (${Math.min(v.ia, v.ib)})` : ''}</small></div><div class="e12o e1"><b>En E1</b><span>${nm(e1)}</span><small>métrique ${Math.min(t1a, t1b)} (A : ${v.ia}+${v.ea}=${t1a} · B : ${v.ib}+${v.eb}=${t1b})</small></div>`;
  };
  el.addEventListener('input', e => { const k = e.target.dataset.k; if (k) { v[k] = +e.target.value; draw(); } });
  draw();
};

G.WIDGETS = W; G.ROUTER_SVG = ROUTER;
})(window);

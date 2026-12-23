/* Uptime — cours ENCOR « eBGP et policy-based routing » : mini-jeux propres au cours.
   Chaque verdict est recalculé par le modèle du simulateur (G.XBGP : sessions, élection, route-map de PBR), jamais lu dans une réponse figée ;
   les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.XBGP, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };

// ------------------------------------------------------------ xbterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? } ; ran(regex, routeur?) : commande déjà tapée ?
W.xbterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false);
  if (o.solved) for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]);
  for (const [r, t] of o.prep || []) play(L, r, t);
  for (const r of Object.values(L.R)) { r.out.length = 0; r.hits = {}; r.dbg = r.dbgF = r.dbgP = false; for (const a of Object.values(r.acl)) a.e.forEach(x => { x.hits = 0; }); }
  let cur = tabs[0], won = false; const T = {};
  el.innerHTML = `<div class="game xb xb-term"><ol class="xb-tasks">${o.tasks.map((t, i) => `<li data-t="${i}"><span class="xb-dot" aria-hidden="true"></span><span>${t.t}</span></li>`).join('')}</ol>
    ${tabs.length > 1 ? `<div class="xb-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="xb-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const check = () => {
    o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api, ran); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } });
    if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); }
  };
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/\bint\w*\s/, 'interface ').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); check(); };
  const mount = $(el, '.xb-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="xb-out"></pre><input class="xb-in" aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { cur = r; for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[cur].focus(); } });
  show(cur); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
  el._xb = { L, exec: (r, t) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of t.split('\n')) { E.exec(S, l); on(r)(l); } } };
};

// ------------------------------------------------------------ xbelect : élire le chemin, puis nommer le critère décisif
const CRIT = [['weight', 'Weight'], ['lp', 'Local-preference'], ['local', 'Origine locale'], ['aspath', 'Longueur d\'AS_PATH'], ['origin', 'Origin'], ['med', 'MED'], ['ebgp', 'eBGP avant iBGP'], ['igp', 'Coût IGP du next-hop'], ['age', 'Chemin eBGP le plus ancien'], ['rid', 'Router-ID'], ['peer', 'Adresse du voisin']];
const mk = (p, i) => ({ w: 0, lp: 100, local: false, as: [], o: 'i', med: null, ebgp: true, igp: 0, prid: i + 1, seq: 1, pip: i + 1, valid: true, ...p, as: String(p.as || '').split(' ').filter(Boolean).map(Number), prid: p.rid ? NS.ip2n(p.rid) : i + 1, pip: p.ip ? NS.ip2n(p.ip) : i + 1 });
W.xbelect = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const P = r.paths.map(mk), ok = P.filter(p => p.valid), win = NS.elect(ok, r.opt || {}), wi = P.indexOf(win), cs = CRIT.map(c => c[0]);
  const key = ok.filter(p => p !== win).map(p => NS.better(win, p, r.opt || {})[1]).sort((x, y) => cs.indexOf(y) - cs.indexOf(x))[0];
  const col = (n, f, show) => show ? [n, f] : null, any = f => P.some(f);
  const cols = [['Voisin', (p, i) => r.paths[i].ip || '—'], ['Weight', p => p.w], ['LocPrf', p => p.lp], ['AS_PATH', p => p.as.join(' ') || '(vide)'], ['Origin', p => p.o], ['MED', p => p.med ?? '—'], ['Type', p => p.local ? 'locale' : p.ebgp ? 'eBGP' : 'iBGP'], col('IGP', p => p.igp, any(p => p.igp)), col('Reçu', p => p.seq === 1 ? 'il y a 9 j' : p.seq === 2 ? 'il y a 2 h' : 'à l\'instant', any(p => p.seq !== 1)), col('Router-ID', (p, i) => r.paths[i].rid || '—', any((p, i) => p && r.paths[P.indexOf(p)].rid))].filter(Boolean);
  b.classList.add('xb');
  b.innerHTML = `${r.p ? `<p class="pickq">${r.p}</p>` : ''}<div class="xb-scroll"><table class="xb-tbl"><thead><tr><th></th>${cols.map(c => `<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>${P.map((p, i) => `<tr data-row="${i}" class="${p.valid ? '' : 'xb-inv'}"><td><button type="button" class="btn ghost sm" data-w="${i}">${'ABCD'[i]}</button></td>${cols.map(c => `<td><code>${esc(c[1](p, i))}</code></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="xb-q" aria-live="polite">Clique la lettre du chemin élu.</p><div class="xb-crit" hidden>${CRIT.map(c => `<button type="button" class="chip" data-c="${c[0]}">${c[1]}</button>`).join('')}</div>`;
  let good = true;
  b.addEventListener('click', e => {
    const w = e.target.closest('[data-w]'), c = e.target.closest('[data-c]');
    if (w && !b.dataset.s) { b.dataset.s = 1; good = +w.dataset.w === wi; b.querySelectorAll('[data-w]').forEach(x => { x.disabled = true; }); $(b, `[data-row="${wi}"]`).classList.add('xb-win'); if (!good) $(b, `[data-row="${w.dataset.w}"]`).classList.add('xb-lose'); $(b, '.xb-crit').hidden = false; $(b, '.xb-q').textContent = `${good ? 'Oui' : 'Non'}, c'est ${'ABCD'[wi]}. Et quel critère a tranché en dernier ?`; return; }
    if (c && b.dataset.s === '1') { b.dataset.s = 2; const y = c.dataset.c === key; b.querySelectorAll('[data-c]').forEach(x => { x.disabled = true; if (x.dataset.c === key) x.classList.add('right'); else if (x === c) x.classList.add('xb-bad'); }); done(good && y, r.w); }
  });
}, solve, o.intro || 'Deux questions par manche : quel chemin gagne, et grâce à quel critère.');

// ------------------------------------------------------------ xbpeer : l'atelier du voisinage (la session est réellement montée par le modèle)
const PEER = [
  { k: 'ip', t: 'Adresse de Gi0/0/0', o: [['192.0.2.18/30', '192.0.2.18/30'], ['192.0.2.10/30', '192.0.2.10/30'], ['192.0.2.10/32', '192.0.2.10/32']] },
  { k: 'as', t: 'neighbor 192.0.2.9 remote-as', o: [['65001', '65001'], ['64506', '64506'], ['64505', '64505']] },
  { k: 'pw', t: 'neighbor 192.0.2.9 password', o: [['', '(aucun)'], ['fibre-2026', 'fibre-2026'], ['Fibre-2026', 'Fibre-2026']] },
  { k: 'act', t: 'address-family ipv4', o: [['0', 'pas d\'activate'], ['1', 'neighbor … activate']] },
  { k: 'acl', t: 'ACL en entrée de Gi0/0/0', o: [['deny ip any any', 'icmp seulement'], ['permit tcp any eq bgp any', 'icmp + TCP depuis le port 179'], ['permit udp any any eq bgp', 'icmp + UDP 179']] },
];
W.xbpeer = (el, o = {}, solve = () => {}) => {
  const st = { ip: '192.0.2.18/30', as: '64506', pw: 'fibre-2026', act: '0', acl: 'deny ip any any' }; let won = false, n = 0;
  el.innerHTML = `<div class="game xb xb-peer"><div class="xb-cfgs"><div class="xb-card"><h5>R1 · AS 65001 (à toi)</h5>${PEER.map(f => `<div class="xb-f"><span class="xb-l" id="xb-l-${f.k}">${f.t}</span><div class="xb-seg" role="group" aria-labelledby="xb-l-${f.k}">${f.o.map((x, i) => `<button type="button" class="btn ghost sm" data-f="${f.k}" data-i="${i}" aria-pressed="false">${esc(x[1])}</button>`).join('')}</div></div>`).join('')}</div>
    <div class="xb-card"><h5>ONDA · AS 64505 (bien configuré)</h5><pre class="cfgx">interface GigabitEthernet0/0/0
 ip address 192.0.2.9 255.255.255.252
router bgp 64505
 neighbor 192.0.2.10 remote-as 65001
 neighbor 192.0.2.10 password Fibre-2026</pre><h5>Ce que R1 affiche</h5><pre class="cfgx xb-see" aria-live="polite"></pre></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const spec = { routers: { R1: { ifs: { 'Gi0/0/0': { ip: st.ip } }, cfg: `ip access-list extended IN\n permit icmp any any\n ${st.acl}\ninterface gi0/0/0\n ip access-group IN in\nrouter bgp 65001\n bgp router-id 1.1.1.1\n no bgp default ipv4-unicast\n neighbor 192.0.2.9 remote-as ${st.as}\n${st.pw ? ` neighbor 192.0.2.9 password ${st.pw}\n` : ''}${st.act === '1' ? ' address-family ipv4\n neighbor 192.0.2.9 activate' : ''}` }, ONDA: { ifs: { 'Gi0/0/0': { ip: '192.0.2.9/30' } }, cfg: 'router bgp 64505\n bgp router-id 5.5.5.5\n neighbor 192.0.2.10 remote-as 65001\n neighbor 192.0.2.10 password Fibre-2026' } }, links: [['R1:Gi0/0/0', 'ONDA:Gi0/0/0']] };
    const L = E.createLab(spec), s = L.c.sess.R1['192.0.2.9'], S = E.session(L, 'R1'); S.mode = 'priv';
    const row = E.exec(S, 'show ip bgp summary | include ^192').out, up = s.st === 'Established';
    el.querySelectorAll('[data-f]').forEach(b => { const f = PEER.find(x => x.k === b.dataset.f), y = f.o[+b.dataset.i][0] === st[f.k]; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    $(el, '.xb-see').textContent = `R1# ping 192.0.2.9\nSuccess rate is ${NS.api.ping(L, 'R1', '192.0.2.9') ? 100 : 0} percent\nR1# show ip bgp summary\n${row ? 'Neighbor  AS  State/PfxRcd\n' + row.trim().split(/\s+/).filter((x, i, l) => i === 0 || i === 2 || i === l.length - 1).join('  ') : '(192.0.2.9 n\'apparaît pas)'}\nR1# show logging\n${s.log || (up ? '%BGP-5-ADJCHANGE: neighbor 192.0.2.9 Up' : '(rien sur BGP)')}`;
    if (up) { fb(el, true, `<b>Established.</b> Tu viens de suivre l'ordre du dépannage : le lien et l'adresse, la famille d'adresses, le port TCP 179, puis le contenu de l'OPEN et le mot de passe. Remarque l'ACL : il suffit de laisser entrer les réponses (port <b>source</b> 179) pour que R1 ouvre lui-même la session.`); if (!won) { won = true; solve(); } }
    else fb(el, true, s.naf ? 'Le voisin n\'apparaît même pas dans le résumé IPv4 : regarde les familles d\'adresses.' : s.st === 'Idle' && !s.log ? 'Idle, sans aucun message, et le ping échoue : R1 ne sait pas joindre 192.0.2.9 sur un réseau connecté.' : s.log && /BADAUTH/.test(s.log) ? 'TCP est rejeté par la signature MD5. La casse compte.' : s.log ? 'TCP passe, mais l\'OPEN est refusé : lis la notification.' : 'Le ping passe, la session reste Active et rien n\'est journalisé : TCP 179 n\'aboutit pas.');
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; const f = PEER.find(x => x.k === b.dataset.f); st[f.k] = f.o[+b.dataset.i][0]; n++; draw(); });
  draw();
};

// ------------------------------------------------------------ xbmed : le banc du MED (ordre d'arrivée, deterministic-med, always-compare-med)
W.xbmed = (el, o = {}, solve = () => {}) => {
  const P = { A: { n: 'A', as: [64500, 64999], med: 100, prid: 3 }, B: { n: 'B', as: [64510, 64999], med: 50, prid: 2 }, C: { n: 'C', as: [64500, 64999], med: 10, prid: 1 } };
  let ord = ['C', 'B', 'A'], opt = { det: false, acm: false }, won = false; const got = [false, false, false];
  const GOALS = ['Obtiens le résultat absurde : <b>A</b> élu, alors que C, du même AS, a un meilleur MED.', 'Active <code>bgp deterministic-med</code> : A ne doit plus gagner, avec le même ordre d\'arrivée.', 'Fais gagner le plus petit MED de tous (<b>C</b>), même arrivé en dernier, avec <code>bgp always-compare-med</code>.'];
  const base = p => ({ w: 0, lp: 100, local: false, o: 'i', ebgp: true, pip: p.prid, valid: true, ...p, seq: ord.indexOf(p.n) + 1 });
  const nm = { med: 'même AS voisin ou comparaison forcée : MED le plus bas', age: 'AS voisins différents, MED ignoré : le plus ancien', rid: 'router-ID le plus bas' };
  const trace = () => { const l = ord.slice().reverse().map(k => base(P[k])), t = []; const duel = (a, b) => { const [y, c] = NS.better(a, b, opt), w = y ? a : b; t.push(`${a.n} contre ${b.n} : <b>${w.n}</b> (${nm[c] || c})`); return w; }; const run = x => x.reduce((a, p) => a ? duel(p, a) : p, null); if (!opt.det) run(l); else { const g = new Map(); l.forEach(p => { const k = p.as[0]; if (!g.has(k)) g.set(k, []); g.get(k).push(p); }); run([...g].map(([k, v]) => { t.push(`groupe AS ${k} : ${v.map(p => p.n).join(', ')}`); return run(v); })); } return t; };
  el.innerHTML = `<div class="game xb xb-med"><ol class="xb-tasks">${GOALS.map((g, i) => `<li data-t="${i}"><span class="xb-dot" aria-hidden="true"></span><span>${g}</span></li>`).join('')}</ol><div class="xb-medg"><div><h5>Ordre d'arrivée, du plus ancien au plus récent</h5><div class="xb-ord"></div></div><div><h5>router bgp 65001</h5><div class="xb-sw2"><button type="button" class="btn ghost sm" data-o="det" aria-pressed="false">bgp deterministic-med</button><button type="button" class="btn ghost sm" data-o="acm" aria-pressed="false">bgp always-compare-med</button></div><h5>Comparaisons, dans l'ordre où IOS les fait</h5><ol class="xb-tr"></ol></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const w = NS.elect(ord.map(k => base(P[k])), opt).n;
    $(el, '.xb-ord').innerHTML = ord.map((k, i) => `<div class="xb-p ${k === w ? 'xb-win' : ''}"><b>${k}</b><span>AS voisin ${P[k].as[0]}<br>MED ${P[k].med}</span><span class="xb-pb"><button type="button" class="btn ghost sm" data-mv="${i}" ${i ? '' : 'disabled'} aria-label="${k} arrive plus tôt">plus tôt</button></span></div>`).join('');
    $(el, '.xb-tr').innerHTML = trace().map(x => `<li>${x}</li>`).join('');
    el.querySelectorAll('[data-o]').forEach(b => { b.classList.toggle('on', opt[b.dataset.o]); b.setAttribute('aria-pressed', opt[b.dataset.o]); });
    if (!opt.det && !opt.acm && w === 'A') got[0] = true; if (got[0] && opt.det && !opt.acm && ord[0] === 'A' && w !== 'A') got[1] = true; if (opt.acm && ord[2] === 'C' && w === 'C') got[2] = true;
    got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));
    if (got.every(Boolean)) { fb(el, true, `Chemin élu : <b>${w}</b>. Sans option, le résultat dépendait de l'ordre d'arrivée, donc du dernier redémarrage. <code>deterministic-med</code> regroupe d'abord par AS voisin ; <code>always-compare-med</code> compare les MED entre AS différents, ce qui n'a de sens que si ces AS se sont accordés sur une échelle.`); if (!won) { won = true; solve(); } }
    else fb(el, true, `Chemin élu : <b>${w}</b>.`);
  };
  el.addEventListener('click', e => { const m = e.target.closest('[data-mv]'), q = e.target.closest('[data-o]'); if (m) { const i = +m.dataset.mv; [ord[i - 1], ord[i]] = [ord[i], ord[i - 1]]; } else if (q) opt[q.dataset.o] = !opt[q.dataset.o]; else return; draw(); });
  draw();
};

// ------------------------------------------------------------ xbflow : le paquet face à la route-map (quelle séquence décide, et par où il sort)
// opts = { cfg: configuration ajoutée à R1, rounds: [{ p, src, dst, proto?, dp?, len?, down?: [interfaces de R1], w }] }
W.xbflow = (el, o = {}, solve = () => {}) => {
  const L0 = E.createLab(labOf('encbgp-6')); play(L0, 'R1', 'configure terminal\n' + o.cfg);
  const name = L0.R.R1.ifs['Gi0/0/2'].pol, rm = L0.R.R1.rm[name], seqs = Object.keys(rm).map(Number).sort((a, b) => a - b), txt = NS.runText(L0.R.R1).split('\n');
  const block = s => { const i = txt.indexOf(`route-map ${name} ${rm[s].act} ${s}`), out = []; for (let k = i; k < txt.length && (k === i || /^ /.test(txt[k])); k++) out.push(txt[k]); return out.join('\n'); };
  const acls = txt.filter((l, i) => { let k = i; while (k >= 0 && /^ /.test(txt[k])) k--; return /^ip access-list/.test(txt[k]); }).join('\n');
  rounds(el, o.rounds, (b, r, done) => {
    const L = r.down ? NS.api.whatIf(L0, M => r.down.forEach(i => { M.R.R1.ifs[i].shut = true; })) : L0;
    const pkt = { src: NS.ip2n(r.src), dst: NS.ip2n(r.dst), proto: r.proto || 'icmp', sp: r.sp || 50000, dp: r.dp, len: r.len || 100 }, d = NS.pbrDecide(L, L.R.R1, name, pkt), hop = (NS.api.path(L, 'DIST', r.src, r.dst, { proto: pkt.proto, sp: pkt.sp, dp: pkt.dp, len: pkt.len }) || [])[1];
    const S = d.seq != null ? d.seq : -1, X = hop === 'ISP2' ? 1 : hop === 'ISP1' ? 0 : 2; let a = null;
    b.classList.add('xb');
    b.innerHTML = `<div class="xb-pkt"><b>Paquet reçu sur Gi0/0/2</b><code>${esc(`${r.src} → ${r.dst}   ${pkt.proto}${pkt.dp ? ' port ' + pkt.dp : ''}   ${pkt.len} octets`)}</code>${r.p ? `<span>${r.p}</span>` : ''}</div>
      <div class="xb-fl"><div><h5>Listes d'accès</h5><pre class="cfgx">${esc(acls)}</pre></div><div><h5>Quelle séquence décide ?</h5>${seqs.map(s => `<button type="button" class="xb-seq" data-s="${s}">${esc(block(s))}</button>`).join('')}<button type="button" class="xb-seq" data-s="-1">Aucune : le paquet arrive au bout de la route-map</button></div></div>
      <p class="xb-q" aria-live="polite">Par où sort-il ?</p><div class="xb-out3"><button type="button" class="chip" data-x="0" disabled>Opérateur 1 (table de routage)</button><button type="button" class="chip" data-x="1" disabled>Opérateur 2 (198.51.100.1)</button><button type="button" class="chip" data-x="2" disabled>Il est jeté</button></div>`;
    b.addEventListener('click', e => {
      const s = e.target.closest('[data-s]'), x = e.target.closest('[data-x]');
      if (s && a == null) { a = +s.dataset.s === S; b.querySelectorAll('[data-s]').forEach(q => { q.disabled = true; if (+q.dataset.s === S) q.classList.add('right'); else if (q === s) q.classList.add('wrong'); }); b.querySelectorAll('[data-x]').forEach(q => { q.disabled = false; }); return; }
      if (x && a != null && !b.dataset.e) { b.dataset.e = 1; const y = +x.dataset.x === X; b.querySelectorAll('[data-x]').forEach(q => { q.disabled = true; if (+q.dataset.x === X) q.classList.add('right'); else if (q === x) q.classList.add('xb-bad'); }); done(a && y, r.w); }
    });
  }, solve, o.intro || 'Clique la séquence qui décide, puis la sortie du paquet.');
};

// ------------------------------------------------------------ xbspot : trouver dans une sortie réelle la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.xbspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('xb');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="xb-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="xb-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l, y = A.includes(i); b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(y, r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');
})(typeof window !== 'undefined' ? window : globalThis);

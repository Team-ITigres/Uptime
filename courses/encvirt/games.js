/* Uptime — cours ENCOR « Virtualisation, VRF et tunnels » : mini-jeux propres au cours.
   Les verdicts des jeux réseau sont recalculés par le modèle du simulateur (G.XVRT) : tables, état des tunnels, tailles.
   Les réponses se comparent par index ou identifiant, jamais par libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, NS = G.XVRT, E = G.ENGINE, LABS = G.LABS;
const { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const labOf = id => LABS.find(l => l.id === id);
const play = (L, r, text) => { const S = E.session(L, r); S.mode = 'priv'; for (const l of String(text).split('\n')) E.exec(S, l); };
const solved = lab => { const L = E.createLab(lab); for (const r of lab.solOrder || Object.keys(lab.solution)) play(L, r, lab.solution[r]); return L; };
const goals = G_ => `<ol class="xv-tasks">${G_.map((t, i) => `<li data-t="${i}"><span class="xv-dot" aria-hidden="true"></span><span>${t}</span></li>`).join('')}</ol>`;
const seg = (id, lab, opts) => `<div class="xv-f"><span class="xv-l" id="xv-${id}">${lab}</span><div class="xv-seg" role="group" aria-labelledby="xv-${id}">${opts.map(([v, t]) => `<button type="button" class="btn ghost sm" data-f="${id}" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`;
const press = (el, st) => el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });

// ------------------------------------------------------------ xvterm : de vrais routeurs dans la leçon, avec des consignes vérifiées
// opts = { lab, solved?, prep?: [[routeur, commandes]], tabs: [routeurs], tasks: [{ t, c(L, api, ran) }], win? }
W.xvterm = (el, o = {}, solve = () => {}) => {
  const lab = labOf(o.lab), L = o.solved ? solved(lab) : E.createLab(lab), log = [], tabs = o.tabs || [Object.keys(lab.routers)[0]], done = o.tasks.map(() => false);
  for (const [r, t] of o.prep || []) play(L, r, t);
  L.st.cnt = {}; for (const r of Object.values(L.R)) { r.out.length = 0; r.dbg = {}; for (const a of Object.values(r.acl)) a.e.forEach(x => { x.hits = 0; }); }
  let won = false; const T = {};
  el.innerHTML = `<div class="game xv xv-term">${goals(o.tasks.map(t => t.t))}${tabs.length > 1 ? `<div class="xv-tabs" role="group" aria-label="Routeur">${tabs.map(r => `<button type="button" class="btn ghost sm" data-tab="${r}" aria-pressed="false">${r}</button>`).join('')}</div>` : ''}<div class="xv-mount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const ran = (re, r) => log.some(x => (!r || x.r === r) && re.test(x.l));
  const check = () => { o.tasks.forEach((t, i) => { if (done[i]) return; let v = false; try { v = !!t.c(L, E.api, ran); } catch (e) { v = false; } if (v) { done[i] = true; el.querySelector(`[data-t="${i}"]`).classList.add('y'); } }); if (!won && done.every(Boolean)) { won = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } };
  const canon = l => l.trim().toLowerCase().replace(/^do\s+/, '').replace(/^sh\w*\s/, 'show ').replace(/^show int\w*/, 'show interfaces').replace(/^show run\S*/, 'show run').replace(/\s+/g, ' ');
  const on = r => l => { log.push({ r, l: canon(typeof l === 'string' ? l : '') }); check(); };
  const mount = $(el, '.xv-mount'), U = G.Uptime;
  for (const r of tabs) {
    if (U && U.term && U.term.create) { const t = U.term.create({ E, L, name: r, banner: `${r} : IOS XE simulé. « enable » d'abord ; « ? » et Tab aident.`, onCommand: on(r), onActivity: () => {} }); T[r] = t; mount.appendChild(t.el); }
    else { const d = document.createElement('div'), S = E.session(L, r); d.innerHTML = '<pre class="xv-out"></pre><input aria-label="Commande">'; $(d, 'input').addEventListener('keydown', e => { if (e.key !== 'Enter') return; const l = e.target.value; e.target.value = ''; $(d, 'pre').textContent += E.prompt(S) + l + '\n' + (E.exec(S, l).out || '') + '\n'; on(r)(l); }); T[r] = { el: d, show() {}, hide() {}, focus() {} }; mount.appendChild(d); }
  }
  const show = r => { for (const k of tabs) { T[k].el.style.display = k === r ? '' : 'none'; k === r ? T[k].show() : T[k].hide(); } el.querySelectorAll('[data-tab]').forEach(b => { const y = b.dataset.tab === r; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); }); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); T[b.dataset.tab].focus(); } });
  show(tabs[0]); fb(el, true, 'Tape les commandes : chaque consigne se coche dès qu\'elle est remplie.');
};

// ------------------------------------------------------------ xvspot : trouver dans une sortie réelle la ligne qui répond à la question
// opts.rounds = [{ p, out: 'texte', a: index de ligne ou [index], w }]
W.xvspot = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const A = [].concat(r.a); b.classList.add('xv');
  b.innerHTML = `<p class="pickq">${r.p}</p><div class="xv-lines" role="group" aria-label="Sortie du routeur">${r.out.split('\n').map((l, i) => l.trim() ? `<button type="button" data-l="${i}">${esc(l)}</button>` : '<span class="xv-nl">&nbsp;</span>').join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-l]'); if (!t || b.dataset.e) return; b.dataset.e = 1; const i = +t.dataset.l; b.querySelectorAll('[data-l]').forEach(x => { x.disabled = true; if (A.includes(+x.dataset.l)) x.classList.add('ok'); else if (x === t) x.classList.add('ko'); }); done(A.includes(i), r.w); });
}, solve, o.intro || 'Clique la ligne qui répond à la question.');

// ------------------------------------------------------------ xvhost : qui tombe quand une couche tombe ?
W.xvhost = (el, o = {}, solve = () => {}) => {
  const st = { ty: '1' }; let broken = null, won = false; const got = [false, false, false, false];
  const GOALS = ['En <b>type 1</b>, trouve la panne qui n\'arrête qu\'<b>une seule</b> machine virtuelle.', 'En <b>type 1</b>, trouve la couche logicielle dont la panne arrête tout.', 'Passe en <b>type 2</b> et trouve la couche <b>supplémentaire</b> dont la panne arrête tout.', 'Compare : en type 2, montre qu\'un navigateur qui sature le poste gêne aussi les machines virtuelles.'];
  const stack = () => st.ty === '1' ? [['hw', 'Matériel : processeurs, mémoire, cartes réseau'], ['hyp', 'Hyperviseur de type 1']] : [['hw', 'Matériel : processeurs, mémoire, carte réseau'], ['os', 'Système hôte : Windows, macOS ou Linux'], ['hyp', 'Hyperviseur de type 2, une application du poste']];
  const eff = () => { const all = { hw: 1, hyp: 1, os: 1 }; return ['web', 'dns', 'c8k'].map(v => all[broken] ? 2 : broken === v ? 2 : broken === 'app' ? 1 : 0); };
  const VM = [['web', 'VM site web', 'Linux'], ['dns', 'VM DNS', 'Windows Server'], ['c8k', 'VM routeur', 'IOS XE']];
  const WHY = { hw: 'Le matériel porte tout. Seul un <b>second</b> hôte, avec redémarrage automatique des machines virtuelles, protège de cette panne.', os: 'Le système hôte est sous l\'hyperviseur de type 2 : un redémarrage de mise à jour suffit à couper toutes les machines virtuelles. Le type 1 n\'a pas cette couche.', app: 'Le navigateur et l\'hyperviseur sont deux applications du même système hôte : elles se disputent processeur et mémoire. Rien ne s\'arrête, tout ralentit.', web: 'Le noyau du site web a planté, et lui seul. Les autres machines ont leur propre système : c\'est l\'<b>isolation</b>.', dns: 'Une machine virtuelle arrêtée n\'emporte pas ses voisines : chacune a son propre noyau.', c8k: 'Le routeur virtuel est une machine virtuelle comme les autres. Attention tout de même : si les autres machines sortent <b>par lui</b>, elles tournent encore, mais isolées.' };
  const draw = () => {
    const S = stack(), e = eff(), b = k => broken === k; if (st.ty === '2') WHY.hyp = 'L\'application hyperviseur a planté : toutes ses machines virtuelles s\'arrêtent, mais le poste et le navigateur continuent.'; else WHY.hyp = 'L\'hyperviseur porte toutes les machines virtuelles de l\'hôte. C\'est pour cela qu\'on le garde minimal et à jour, et qu\'on en a plusieurs.';
    $(el, '.xv-stack').innerHTML = `<div class="xv-vms">${VM.map(([k, n, g], i) => `<button type="button" class="xv-vm ${['', 'slow', 'dead'][e[i]]}" data-b="${k}"><b>${n}</b><span>${g}</span><em>${['en marche', 'ralentie', 'arrêtée'][e[i]]}</em></button>`).join('')}${st.ty === '2' ? `<button type="button" class="xv-vm app ${b('app') ? 'slow' : broken === 'os' || broken === 'hw' ? 'dead' : ''}" data-b="app"><b>Navigateur</b><span>application du poste</span><em>${b('app') ? 'sature le poste' : broken === 'os' || broken === 'hw' ? 'arrêté' : 'en marche'}</em></button>` : ''}</div>${S.slice().reverse().map(([k, n]) => `<button type="button" class="xv-lay ${b(k) || (broken === 'hw' || (broken === 'os' && k === 'hyp')) ? 'dead' : ''}" data-b="${k}">${n}</button>`).join('')}`;
    press(el, st);
    if (st.ty === '1' && ['web', 'dns', 'c8k'].includes(broken)) got[0] = true; if (st.ty === '1' && broken === 'hyp') got[1] = true; if (st.ty === '2' && broken === 'os') got[2] = true; if (st.ty === '2' && broken === 'app') got[3] = true;
    got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));
    fb(el, true, broken ? WHY[broken] : 'Clique une couche ou une machine pour la mettre en panne.'); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.innerHTML = `<div class="game xv xv-hostg">${goals(GOALS)}${seg('ty', 'Architecture', [['1', 'Type 1 (bare metal)'], ['2', 'Type 2 (hébergé)']])}<div class="xv-stack"></div><div class="gfb" aria-live="polite"></div></div>`;
  el.addEventListener('click', e => { const f = e.target.closest('[data-f]'), b = e.target.closest('[data-b]'); if (f) { st.ty = f.dataset.v; broken = null; } else if (b) broken = broken === b.dataset.b ? null : b.dataset.b; else return; draw(); });
  draw();
};

// ------------------------------------------------------------ xvsw : le banc du commutateur virtuel (port groups, VLAN, uplink, trunk physique)
W.xvsw = (el, o = {}, solve = () => {}) => {
  const st = { a: '10', b: '10', c: '10', up: '1', tr: '10' }; let won = false; const got = [false, false, false, false];
  const GOALS = ['Débranche l\'uplink de l\'hôte 1 et prouve que <b>WEB et APP se parlent encore</b> : leur trafic ne sort pas du serveur.', 'Rebranche, mets WEB, APP et BDD dans le VLAN 20, et constate que <b>BDD ne répond plus</b> : le trunk physique ne laisse pas passer 20.', 'Répare depuis le commutateur physique : <b>WEB joint BDD en VLAN 20</b>.', 'Isole APP : WEB joint BDD, <b>mais pas APP</b>, alors que WEB et APP sont sur le même hôte.'];
  const talk = (x, y, same) => st[x] === st[y] && (same || (st.up === '1' && st.tr.split(',').includes(st[x])));
  el.innerHTML = `<div class="game xv xv-swg">${goals(GOALS)}<div class="xv-bench"><div>${seg('a', 'Hôte 1 · port group de WEB', [['10', 'VLAN 10'], ['20', 'VLAN 20']])}${seg('b', 'Hôte 1 · port group de APP', [['10', 'VLAN 10'], ['20', 'VLAN 20']])}${seg('c', 'Hôte 2 · port group de BDD', [['10', 'VLAN 10'], ['20', 'VLAN 20']])}${seg('up', 'Hôte 1 · uplink (vmnic0)', [['1', 'branché'], ['0', 'débranché']])}${seg('tr', 'Commutateur physique · VLAN autorisés sur le trunk', [['10', '10'], ['10,20', '10,20']])}</div><svg viewBox="0 0 420 300" class="xv-svg" role="img" aria-label="Deux hôtes et un commutateur physique"></svg></div><div class="gfb" aria-live="polite"></div></div>`;
  const vm = (x, y, n, v) => `<g class="xv-v${v}"><rect x="${x}" y="${y}" width="76" height="40" rx="9"/><text x="${x + 38}" y="${y + 18}">${n}</text><text x="${x + 38}" y="${y + 33}" class="s">VLAN ${v}</text></g>`;
  const draw = () => {
    const ab = talk('a', 'b', true), ac = talk('a', 'c', false), bc = talk('b', 'c', false), L = (x1, y1, x2, y2, c) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c}"/>`;
    $(el, 'svg').innerHTML = `<rect x="8" y="10" width="238" height="170" rx="16" class="host"/><text x="20" y="30" class="h">Hôte 1</text><rect x="276" y="10" width="136" height="170" rx="16" class="host"/><text x="288" y="30" class="h">Hôte 2</text>${L(75, 84, 75, 130, 'w')}${L(175, 84, 175, 130, 'w')}${L(344, 84, 344, 130, 'w')}${vm(37, 44, 'WEB', st.a)}${vm(137, 44, 'APP', st.b)}${vm(306, 44, 'BDD', st.c)}<rect x="24" y="126" width="206" height="30" rx="8" class="vs"/><text x="127" y="146">vSwitch</text><rect x="290" y="126" width="108" height="30" rx="8" class="vs"/><text x="344" y="146">vSwitch</text>${L(127, 156, 170, 240, st.up === '1' ? 'w' : 'cut')}${L(344, 156, 260, 240, 'w')}<text x="${st.up === '1' ? 122 : 116}" y="206" class="s e">vmnic0</text><rect x="110" y="240" width="210" height="44" rx="10" class="ps"/><text x="215" y="259">Commutateur physique</text><text x="215" y="275" class="s">trunk : ${st.tr}</text>`;
    press(el, st);
    if (st.up === '0' && ab) got[0] = true; if (st.up === '1' && [st.a, st.b, st.c].every(x => x === '20') && !ac) got[1] = true; if (got[1] && ac && st.a === '20') got[2] = true; if (ac && !ab) got[3] = true;
    got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g));
    const w = x => x ? '<b>oui</b>' : 'non', why = st.up === '0' ? 'Sans uplink, un vSwitch reste un commutateur pour les machines du même hôte, mais rien n\'en sort.' : st.a === st.c && !ac ? `Même VLAN ${st.a}, pourtant la trame meurt sur le trunk : le commutateur physique n'autorise que ${st.tr}. Panne classique : l'équipe serveurs a créé le port group, personne n'a prévenu l'équipe réseau.` : !ab && st.a !== st.b ? 'Même hôte, même vSwitch, VLAN différents : il faut un routeur pour passer de l\'un à l\'autre.' : 'Même VLAN et chemin ouvert de bout en bout.';
    fb(el, true, `WEB ↔ APP : ${w(ab)} · WEB ↔ BDD : ${w(ac)} · APP ↔ BDD : ${w(bc)}. ${why}`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); });
  draw();
};

// ------------------------------------------------------------ xvpkt : le paquet cherche sa table (quelle VRF, quelle sortie ?) — recalculé par le modèle
// opts = { lab, prep?, rounds: [{ r: routeur, ifn, src, dst, p?, w }] }
W.xvpkt = (el, o = {}, solve = () => {}) => {
  const L = solved(labOf(o.lab)); for (const [r, t] of o.prep || []) play(L, r, t);
  rounds(el, o.rounds, (b, r, done) => {
    const R = L.R[r.r], v = R.ifs[r.ifn].vrf, g = NS.nextHop(L, r.r, v, NS.ip2n(r.dst)), names = [...Object.keys(R.vrf), ''], outs = [...Object.values(R.ifs).filter(i => i.ip != null && !NS.isLo(i.name)).sort((x, y) => NS.ifOrder(x.name, y.name)).map(i => i.name), '-'], out = g ? g.ifn : '-'; let ok1 = null;
    const rows = L.R[r.r] && names.map(n => { const t = NS.ribOf(L, r.r, n).filter(e => e.code !== 'L'); return `<div class="xv-tb"><b>${n || 'table globale'}</b><pre>${t.length ? t.map(e => esc(`${NS.pad(e.code, 5)}${NS.pad(NS.pk(e.p, e.m), 16)} ${e.ifn}`)).join('\n') : '(vide)'}</pre></div>`; }).join('');
    b.classList.add('xv'); b.innerHTML = `<div class="xv-pkt"><b>${r.r} reçoit un paquet sur ${NS.longIf(r.ifn)}</b><code>${r.src} → ${r.dst}</code>${r.p ? `<span>${r.p}</span>` : ''}</div><div class="xv-tbs">${rows}</div><p class="xv-q" aria-live="polite">Dans quelle table SIEGE cherche-t-il ?</p>`.replace('SIEGE cherche', r.r + ' cherche') + `<div class="xv-row">${names.map((n, i) => `<button type="button" class="chip" data-n="${i}">${n || 'table globale'}</button>`).join('')}</div><p class="xv-q">Et par où sort le paquet ?</p><div class="xv-row">${outs.map((n, i) => `<button type="button" class="chip" data-o="${i}" disabled>${n === '-' ? 'Il est jeté' : n}</button>`).join('')}</div>`;
    const mark = (sel, key, good, t) => b.querySelectorAll(sel).forEach(x => { x.disabled = true; if (+x.dataset[key] === good) x.classList.add('right'); else if (x === t) x.classList.add('xv-bad'); });
    b.addEventListener('click', e => { const n = e.target.closest('[data-n]'), x = e.target.closest('[data-o]'); if (n && ok1 == null) { ok1 = +n.dataset.n === names.indexOf(v); mark('[data-n]', 'n', names.indexOf(v), n); b.querySelectorAll('[data-o]').forEach(q => { q.disabled = false; }); return; } if (x && ok1 != null && !b.dataset.e) { b.dataset.e = 1; mark('[data-o]', 'o', outs.indexOf(out), x); done(ok1 && +x.dataset.o === outs.indexOf(out), r.w); } });
  }, solve, o.intro || 'D\'abord la table, ensuite la sortie.');
};

// ------------------------------------------------------------ xvmtu : le banc des enveloppes (octets ajoutés, MTU, MSS)
W.xvmtu = (el, o = {}, solve = () => {}) => {
  const st = { m: 'gre', k: '0', c: 'gcm-256' }; let won = false; const got = [false, false, false, false];
  const GOALS = ['GRE seul, sans clé : lis la MTU du tunnel, puis ajoute une <b>clé</b> et observe les 4 octets perdus.', 'GRE protégé en AES-GCM : passe de <b>transport</b> à <b>tunnel</b>. Combien d\'octets coûte le second en-tête IP ?', 'Trouve la combinaison <b>la plus gourmande</b> du banc : MTU la plus faible.', 'Vérifie que <code>ip mtu 1400</code> couvre <b>même ce pire cas</b> : affiche le verdict « 1400 passe » en AES-CBC, mode tunnel, avec clé.'];
  const calc = s => { const g = /gcm/.test(s.c), t = { enc: s.c.split('|')[0], int: g ? null : 'sha256', mode: s.m === 'tunnel' ? 'tunnel' : s.m === 'vti' ? 'tunnel' : 'transport' }; const r = { ipsp: { P: { tset: 'T' } }, tset: { T: t } }, i = { tun: { mode: s.m === 'vti' ? 'ipsec' : 'gre', key: s.k === '1' && s.m !== 'vti' ? 1 : null, prot: s.m === 'gre' ? null : 'P' } }; return NS.tunMtu(r, i); };
  let seen = {};
  el.innerHTML = `<div class="game xv xv-mtug">${goals(GOALS)}<div class="xv-bench"><div>${seg('m', 'Type de tunnel', [['gre', 'GRE'], ['transport', 'GRE + IPsec, transport'], ['tunnel', 'GRE + IPsec, tunnel'], ['vti', 'VTI']])}${seg('k', 'Clé GRE (tunnel key)', [['0', 'sans'], ['1', 'avec']])}${seg('c', 'Chiffrement ESP', [['gcm-256', 'AES-GCM 256'], ['aes-256', 'AES-CBC 256 + SHA-256']])}</div><div class="xv-res"></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    const m = calc(st), gre = st.m !== 'vti', k = gre && st.k === '1', g = /gcm/.test(st.c), P = []; press(el, st);
    P.push(['IP externe', 20, 'ip']); if (st.m !== 'gre') P.push(['ESP', 8, 'esp'], ['IV', g ? 8 : 16, 'esp']); if (st.m === 'tunnel') P.push(['IP du GRE', 20, 'ip']); if (gre) P.push([k ? 'GRE + clé' : 'GRE', k ? 8 : 4, 'gre']); P.push(['Paquet d\'origine', m, 'in']); if (st.m !== 'gre') P.push(['Fin + contrôle', 2 + 16, 'esp']);
    const tot = P.reduce((a, x) => a + x[1], 0); $(el, '.xv-res').innerHTML = `<div class="xv-bytes">${P.map(([n, v, c]) => `<div class="xv-by ${c}"><span>${n}</span><b>${v}</b></div>`).join('')}${tot < 1500 ? `<div class="xv-by pad"><span>Alignement perdu</span><b>${1500 - tot}</b></div>` : ''}</div><dl class="xv-dl"><dt>Tunnel transport MTU</dt><dd>${m}</dd><dt>MSS TCP maximal</dt><dd>${m - 40}</dd><dt>ip mtu 1400</dt><dd>${m >= 1400 ? '1400 passe' : '1400 est trop grand'}</dd></dl>`;
    seen[`${st.m}|${gre ? st.k : 0}|${st.m === 'gre' ? '-' : st.c}`] = 1; if (seen['gre|0|-'] && seen['gre|1|-']) got[0] = true; if (['0', '1'].some(x => seen[`transport|${x}|gcm-256`] && seen[`tunnel|${x}|gcm-256`])) got[1] = true; if (st.m === 'tunnel' && k && !g) got[2] = got[3] = true;
    got.forEach((x, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', x));
    fb(el, true, st.m === 'gre' ? `GRE ajoute 20 octets d'en-tête IP et ${k ? 8 : 4} octets de GRE : 1500 − ${k ? 28 : 24} = <b>${m}</b>.` : `Le plus gros paquet d'origine qui tienne dans 1500 octets une fois emballé : <b>${m}</b>. ${st.m === 'transport' ? 'En mode transport, ESP réutilise l\'en-tête IP du GRE.' : st.m === 'tunnel' ? 'En mode tunnel, ESP ajoute un second en-tête IP identique au premier : 20 octets pour rien.' : 'Un VTI n\'a pas d\'en-tête GRE du tout.'}`); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f] = b.dataset.v; draw(); });
  draw();
};

// ------------------------------------------------------------ xvline : up ou down, et est-ce que ça passe ? (le modèle rejoue chaque panne)
// opts.rounds = [{ p, lab, solved?, prep: [[routeur, commandes]], r, ifn, dst, src?, v?, w }]
W.xvline = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const lab = labOf(r.lab), L = r.solved === false ? E.createLab(lab) : solved(lab); for (const [rt, t] of r.prep) play(L, rt, 'configure terminal\n' + t);
  const up = NS.api.up(L, r.r, r.ifn), ok = NS.api.ping(L, r.r, r.v || '', r.dst, r.src), Q = [['up', 'down'], ['ça passe', 'ça ne passe pas']], A = [up ? 0 : 1, ok ? 0 : 1]; let s = 0, good = true; b.classList.add('xv');
  b.innerHTML = `<p class="pickq">${r.p}</p><pre class="cfgx">${esc(r.prep.map(([rt, t]) => t.split('\n').map(l => `${rt}(config)# ${l.trim()}`).join('\n')).join('\n'))}</pre>${['Sur ' + r.r + ', « line protocol » de ' + NS.longIf(r.ifn) + ' est…', 'Et un ping de ' + r.r + ' vers ' + r.dst + ' à travers le tunnel ?'].map((q, k) => `<p class="xv-q">${q}</p><div class="xv-row">${Q[k].map((x, i) => `<button type="button" class="chip" data-q="${k}" data-i="${i}" ${k ? 'disabled' : ''}>${x}</button>`).join('')}</div>`).join('')}`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-q]'); if (!t || +t.dataset.q !== s) return; const k = s++, y = +t.dataset.i === A[k]; good = good && y; b.querySelectorAll(`[data-q="${k}"]`).forEach(x => { x.disabled = true; if (+x.dataset.i === A[k]) x.classList.add('right'); else if (x === t) x.classList.add('xv-bad'); }); if (k === 0) b.querySelectorAll('[data-q="1"]').forEach(x => { x.disabled = false; }); else done(good, r.w); });
}, solve, o.intro || 'Deux questions par manche : l\'état de la ligne, puis le trafic.');

// ------------------------------------------------------------ xvike : la table des négociations (les deux côtés, l'étape atteinte, le message) — rejouée par le modèle
W.xvike = (el, o = {}, solve = () => {}) => {
  const st = { g: '14', k: 'derby-2027', id: '203.0.113.6', t: 'aes', f: '1' }; let won = false; const seen = new Set();
  const F = [['g', 'proposal · group', [['14', '14'], ['20', '20']]], ['id', 'profile · match identity', [['203.0.113.6', '203.0.113.6'], ['203.0.113.2', '203.0.113.2']]], ['k', 'keyring · pre-shared-key', [['derby-2027', 'derby-2027'], ['Derby-2027', 'Derby-2027']]], ['t', 'transform-set', [['aes', 'esp-aes 256 + sha256'], ['gcm', 'esp-gcm 256']]], ['f', 'ACL de l\'opérateur', [['1', 'UDP 500 seul'], ['2', 'UDP 500 + ESP']]]];
  const ST = [['init', 'IKE_SA_INIT', 'algorithmes'], ['auth', 'IKE_AUTH', 'identité et clé'], ['child', 'Association ESP', 'transform-set, PFS'], ['data', 'Données', 'ESP circule']];
  const L = solved(labOf('encvirt-6'));
  el.innerHTML = `<div class="game xv xv-ikeg"><div class="xv-bench"><div class="xv-card"><h5>SIEGE (à toi)</h5>${F.map(([k, t, v]) => seg('ike-' + k, t, v)).join('')}</div><div><div class="xv-card"><h5>STADE (bien configuré)</h5><pre class="cfgx">proposal   aes-gcm-256, sha384, group 20
adresse    203.0.113.2
clé        Derby-2027
transform  esp-gcm 256, PFS groupe 20</pre></div><ol class="xv-steps">${ST.map(([k, n, d]) => `<li data-s="${k}"><b>${n}</b><span>${d}</span></li>`).join('')}</ol><h5>debug crypto ikev2, sur SIEGE</h5><pre class="cfgx xv-dbg" aria-live="polite"></pre></div></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    play(L, 'SIEGE', `configure terminal\ncrypto ikev2 proposal P-AURORA\ngroup ${st.g}\ncrypto ikev2 keyring KR-AURORA\npeer STADE\npre-shared-key ${st.k}\ncrypto ikev2 profile IKE-AURORA\nno match identity remote address 203.0.113.2 255.255.255.255\nno match identity remote address 203.0.113.6 255.255.255.255\nmatch identity remote address ${st.id} 255.255.255.255\ncrypto ipsec transform-set TS-GCM ${st.t === 'gcm' ? 'esp-gcm 256' : 'esp-aes 256 esp-sha256-hmac'}\nmode tunnel`);
    const n = L.c.nego['SIEGE|Tu0'], ok = n && n.ok, data = ok && st.f === '2', at = !ok ? ['init', 'auth', 'child'].indexOf(n.stage) : data ? 4 : 3; seen.add(at);
    el.querySelectorAll('[data-f]').forEach(b => { const y = String(st[b.dataset.f.slice(4)]) === b.dataset.v; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    el.querySelectorAll('[data-s]').forEach((x, i) => { x.className = i < at ? 'ok' : i === at ? 'ko' : ''; });
    $(el, '.xv-dbg').textContent = ok ? 'Session with IKE ID PAIR (203.0.113.2, 198.51.100.2) is UP' + (data ? '\n#pkts encaps: 5   #pkts decaps: 5' : '\n#pkts encaps: 5   #pkts decaps: 0') : (n.stage === 'child' ? 'Verification of peer\'s authenctication data PASSED\n' : '') + 'IKEv2-ERROR: ' + n.dbg;
    const T = ['Le tout premier échange est refusé : les algorithmes d\'IKE n\'ont rien en commun. Regarde la proposition.', n && n.code === 'id' ? 'Les algorithmes sont acceptés. Mais aucun de tes profils n\'accepte l\'adresse de ce pair : SIEGE ne sait pas quelle clé utiliser.' : 'L\'identité est acceptée, la clé non. La casse compte.', 'Vous vous faites confiance, mais vous n\'êtes pas d\'accord sur la façon de chiffrer les <b>données</b>. Même message qu\'à la première étape, sens différent.', 'IKE est satisfait, la ligne est up… et rien ne revient. IKE passe par UDP 500, les données par le protocole 50.'];
    if (data) { fb(el, true, `<b>Tout circule.</b> Tu as gravi les étages dans l'ordre : ${seen.size - 1} arrêt${seen.size > 2 ? 's' : ''} différent${seen.size > 2 ? 's' : ''} rencontré${seen.size > 2 ? 's' : ''}. En vrai, l'étape atteinte élimine tout ce qui est en dessous.`); if (!won) { won = true; solve(); } } else fb(el, true, T[at]);
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; st[b.dataset.f.slice(4)] = b.dataset.v; draw(); });
  draw();
};

// ------------------------------------------------------------ xvmove : le déménagement à chaud vu du commutateur physique
W.xvmove = (el, o = {}, solve = () => {}) => {
  const st = { at: 1, pg: '20', rarp: '1', mac: 5, moved: false }; let won = false; const got = [false, false, false];
  const GOALS = ['Déplace la VM vers l\'hôte 2 <b>sans annonce</b>, puis envoie une trame du client : elle part au mauvais endroit.', 'Reviens, active l\'annonce RARP, déplace à nouveau : la trame arrive.', 'Déplace la VM alors que le port group de l\'hôte 2 est en <b>VLAN 30</b>, et constate la coupure.'];
  let msg = 'La VM CAISSE est sur l\'hôte 1. Le commutateur a appris sa MAC sur Te1/0/5.', hit = '';
  el.innerHTML = `<div class="game xv xv-mvg">${goals(GOALS)}<div class="xv-bench"><div>${seg('rarp', 'À l\'arrivée, l\'hôte annonce la VM (RARP)', [['1', 'oui'], ['0', 'non']])}${seg('pg', 'Port group « Caisse » de l\'hôte 2', [['20', 'VLAN 20'], ['30', 'VLAN 30']])}<div class="xv-row"><button type="button" class="btn" data-m="1">Déplacer la VM</button><button type="button" class="btn ghost" data-m="2">Trame du client vers la VM</button></div><h5>show mac address-table address 0050.56a1.0c20</h5><pre class="cfgx xv-mac"></pre></div><svg viewBox="0 0 420 270" class="xv-svg" role="img" aria-label="Deux hôtes, un commutateur, un client"></svg></div><div class="gfb" aria-live="polite"></div></div>`;
  const draw = () => {
    press(el, st); const L = (x1, y1, x2, y2, c) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c}"/>`, H = (x, n) => `<rect x="${x}" y="8" width="170" height="104" rx="14" class="host"/><text x="${x + 14}" y="28" class="h">Hôte ${n}</text>${st.at === n ? `<g class="xv-v20"><rect x="${x + 40}" y="42" width="90" height="42" rx="9"/><text x="${x + 85}" y="60">CAISSE</text><text x="${x + 85}" y="76" class="s">…0c20</text></g>` : `<text x="${x + 85}" y="68" class="s">(vide)</text>`}`;
    $(el, 'svg').innerHTML = `${H(14, 1)}${H(236, 2)}${L(99, 112, 170, 160, hit === 5 ? 'cut' : 'w')}${L(321, 112, 250, 160, hit === 6 ? 'good' : 'w')}<text x="112" y="146" class="s e">Te1/0/5</text><text x="306" y="146" class="s" style="text-anchor:start">Te1/0/6</text><rect x="110" y="160" width="200" height="36" rx="10" class="ps"/><text x="210" y="183">Commutateur physique</text>${L(210, 196, 210, 226, 'w')}<g class="xv-v10"><rect x="150" y="226" width="120" height="34" rx="9"/><text x="210" y="248">Client</text></g>`;
    $(el, '.xv-mac').textContent = `Vlan    Mac Address       Type        Ports\n  20    0050.56a1.0c20    DYNAMIC     Te1/0/${st.mac}`; got.forEach((g, i) => el.querySelector(`[data-t="${i}"]`).classList.toggle('y', g)); fb(el, true, msg); if (!won && got.every(Boolean)) { won = true; solve(); }
  };
  el.addEventListener('click', e => {
    const f = e.target.closest('[data-f]'), m = e.target.closest('[data-m]'); hit = '';
    if (f) { st[f.dataset.f] = f.dataset.v; msg = 'Réglage pris en compte pour le prochain déplacement.'; }
    else if (m && m.dataset.m === '1') { st.at = st.at === 1 ? 2 : 1; const ok = st.at === 1 || st.pg === '20'; if (st.at === 1) { st.mac = 5; msg = 'La VM est revenue sur l\'hôte 1, le commutateur l\'a réapprise.'; } else if (!ok) { got[2] = true; msg = '<b>Coupure.</b> La VM tourne, mais ses trames partent maintenant en VLAN 30. Même nom de port group, VLAN différent : c\'est l\'erreur que supprime un vSwitch distribué.'; } else if (st.rarp === '1') { st.mac = 6; msg = 'L\'hôte 2 a émis une trame RARP avec la MAC de la VM : le commutateur a déplacé son entrée vers Te1/0/6.'; } else msg = 'La VM tourne sur l\'hôte 2, mais personne ne l\'a dit au commutateur : il croit toujours la joindre par Te1/0/5.'; }
    else if (m) { const p = st.at === 2 && st.pg === '30'; if (p) msg = 'La trame part en VLAN 20 ; la VM écoute en VLAN 30. Rien.'; else if (st.at === 2 && st.mac === 5) { hit = 5; got[0] = true; msg = 'La trame part vers <b>Te1/0/5</b>, où la VM n\'est plus : perdue. Cela durerait jusqu\'à ce que la VM parle d\'elle-même, ou que l\'entrée expire (300 s par défaut).'; } else { hit = st.at === 2 ? 6 : ''; if (st.at === 2) got[1] = true; msg = 'La trame arrive à la VM.'; } }
    else return; draw();
  });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

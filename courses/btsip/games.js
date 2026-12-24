/* Uptime — cours btsip : mini-jeux propres au cours. Chaque jeu : (el, opts, solve) ; solve() quand l'objectif est atteint.
   Les réponses se comparent par index ou par valeur, jamais par le texte affiché (l'application ajoute des espaces fines). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, B = G.BIP, { fb, shuffle, esc, rounds, reduce } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const POIDS = [128, 64, 32, 16, 8, 4, 2, 1];
// Suite de manches : l'apprenant recommence jusqu'à la bonne réponse, puis passe à la suivante
function manches(el, R, cls, render, solve, intro) {
  let i = 0; el.innerHTML = `<div class="game ipb-g ${cls}"><div class="ipb-gh"><span class="n"></span><div class="ipb-dots">${R.map(() => '<i></i>').join('')}</div></div><div class="ipb-gb"></div><div class="gfb"></div><div class="ipb-gn"><button type="button" class="btn" hidden>Suivant</button></div></div>`;
  const nx = $(el, '.ipb-gn button');
  const show = () => { $(el, '.n').textContent = `${i + 1} sur ${R.length}`; $$(el, '.ipb-dots i').forEach((d, k) => { d.className = k < i ? 'ok' : k === i ? 'on' : ''; }); nx.hidden = true; const b = document.createElement('div'); b.className = 'ipb-gb'; $(el, '.ipb-gb').replaceWith(b); fb(el, true, intro || ''); let end = false;
    render(b, R[i], (ok, why) => { if (end) return; fb(el, ok, (ok ? '<b>Oui.</b> ' : '<b>Pas encore.</b> ') + why); if (!ok) return; end = true; b.classList.add('fini'); $$(el, '.ipb-dots i')[i].className = 'ok'; if (i < R.length - 1) { nx.hidden = false; nx.focus({ preventScroll: true }); } else { fb(el, true, `<b>Oui.</b> ${why} <b>C'est gagné.</b>`); solve(); } }); };
  nx.addEventListener('click', () => { i++; show(); }); show();
}

// ===================================================================== 1. huit interrupteurs : fabriquer un nombre
// opts.but = [57, 192, …]
W.ipboctet = (el, o = {}, solve = () => {}) => manches(el, o.but || [5, 57, 192], 'oct', (b, but, done) => {
  let v = 0; b.innerHTML = `<p class="ipb-q">Fabrique <b>${but}</b></p><div class="ipb-sw8">${POIDS.map(p => `<button type="button" data-p="${p}" aria-pressed="false"><small>${p}</small><b>0</b></button>`).join('')}</div><p class="ipb-sum" aria-live="polite"></p>`;
  const draw = () => { $$(b, '[data-p]').forEach(x => { const on = !!(v & +x.dataset.p); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); $(x, 'b').textContent = on ? 1 : 0; }); $(b, '.ipb-sum').innerHTML = `${POIDS.filter(p => v & p).join(' + ') || '0'} = <b>${v}</b>`; };
  b.addEventListener('click', e => { const t = e.target.closest('[data-p]'); if (!t || b.classList.contains('fini')) return; v ^= +t.dataset.p; draw(); if (v === but) done(true, `${but} s'écrit <code>${but.toString(2).padStart(8, '0')}</code>.`); else fb(el, true, v > but ? `Tu dépasses de ${v - but}. Éteins un poids.` : `Il manque ${but - v}.`); }); draw();
}, solve, 'Clique un poids pour l\'allumer ou l\'éteindre. Commence par le plus grand qui tient.');

// ===================================================================== 2. la ligne du masque : la faire glisser au bon endroit
// opts.rounds = [{ ip, but: 26, q: 'consigne' }]
W.ipbligne = (el, o = {}, solve = () => {}) => manches(el, o.rounds, 'lig', (b, r, done) => {
  let l = r.de || 16; const n = B.p4(r.ip);
  b.innerHTML = `<p class="ipb-q">${r.q}</p><div class="bits"></div><input type="range" min="8" max="30" value="${l}" aria-label="Longueur du masque"><div class="ipb-tiles"></div><button type="button" class="btn">Valider</button>`;
  const draw = () => { const x = B.info(n, l); $(b, '.bits').innerHTML = B.bitsRow(n, l); $(b, '.ipb-tiles').innerHTML = [['Masque', `/${l}`], ['En quatre nombres', x.mask], ['Réseau', x.net], ['Machines possibles', x.hosts.toLocaleString('fr-FR')]].map(k => `<div><small>${k[0]}</small><b>${k[1]}</b></div>`).join(''); }; draw();
  $(b, 'input').addEventListener('input', e => { if (b.classList.contains('fini')) return; l = +e.target.value; draw(); });
  $(b, '.btn').addEventListener('click', () => { if (l === r.but) done(true, r.w || ''); else done(false, r.aide ? r.aide(l) : l < r.but ? 'La partie réseau est trop courte : pousse la ligne vers la droite.' : 'La partie réseau est trop longue : ramène la ligne vers la gauche.'); });
}, solve, 'Fais glisser le curseur : le vert désigne le réseau, l\'orange la machine.');

// ===================================================================== 3. les quatre adresses d'un réseau, à poser sur la règle
// opts.rounds = [{ ip, l }]
const PLACES = [['net', 'Réseau'], ['first', 'Première machine'], ['last', 'Dernière machine'], ['bcast', 'Diffusion']];
W.ipbregle = (el, o = {}, solve = () => {}) => manches(el, o.rounds, 'reg', (b, r, done) => {
  const x = B.info(r.ip, r.l), base = B.p4(x.net), last4 = s => s.split('.').pop(); const vals = PLACES.map(p => x[p[0]]);
  const extra = [B.f4(base + BigInt(x.size)), B.f4(base + BigInt(x.size / 2))].filter(v => !vals.includes(v)); const tiles = shuffle([...vals, ...extra]); let sel = null; const put = {};
  b.innerHTML = `<p class="ipb-q">Pose les quatre adresses du réseau de <code>${r.ip}</code>, masque <b>/${r.l}</b> <small>(${x.mask})</small></p><div class="ipb-rule" aria-hidden="true">${Array.from({ length: Math.min(8, 256 / x.size) }, (_, i) => { const st = i * x.size, me = Number(base & 255n) === st; return `<span class="${me ? 'me' : ''}"><b>${st}</b><small>${st + x.size - 1}</small></span>`; }).join('')}</div>
    <div class="ipb-tilesel">${tiles.map((t, i) => `<button type="button" class="chip" data-t="${i}">${t}</button>`).join('')}</div><div class="ipb-slots">${PLACES.map(p => `<button type="button" data-s="${p[0]}"><small>${p[1]}</small><b>?</b></button>`).join('')}</div>`;
  b.addEventListener('click', e => {
    if (b.classList.contains('fini')) return; const t = e.target.closest('[data-t]'), s = e.target.closest('[data-s]');
    if (t && !t.disabled) { $$(b, '[data-t]').forEach(q => q.classList.remove('sel')); t.classList.add('sel'); sel = t; fb(el, true, 'Maintenant, clique sa place.'); }
    if (s) { if (!sel) { fb(el, true, 'Choisis d\'abord une adresse.'); return; } const k = s.dataset.s, v = tiles[+sel.dataset.t]; if (put[k]) return;
      if (v === x[k]) { put[k] = 1; $(s, 'b').textContent = v; s.classList.add('ok'); sel.disabled = true; sel.classList.remove('sel'); sel = null; if (Object.keys(put).length === 4) done(true, `${B.pas(x.ip, x.l)}`); else fb(el, true, { net: 'Oui : le début du bloc, tous les bits de machine à 0.', first: 'Oui : le début plus un.', last: 'Oui : la fin moins un.', bcast: 'Oui : la fin du bloc, tous les bits de machine à 1.' }[k]); }
      else { s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); fb(el, false, extra.includes(v) && v === extra[0] ? `${v} est déjà le début du bloc suivant.` : `${last4(v)} n'est pas ${{ net: 'le début', first: 'le début plus un', last: 'la fin moins un', bcast: 'la fin' }[k]} du bloc. Regarde la règle : où tombe ${r.ip} ?`); } }
  });
}, solve, 'Repère le bloc surligné, clique une adresse, puis sa place.');

// ===================================================================== 4. le facteur : porte d'à côté ou passerelle ?
// opts.rounds = [{ moi, l, gw, dst, w? }]
W.ipbfacteur = (el, o = {}, solve = () => {}) => manches(el, o.rounds, 'fac', (b, r, done) => {
  const same = B.inNet(4, B.p4(r.moi), B.p4(r.dst), r.l);
  b.innerHTML = `<div class="ipb-fac"><div class="card"><small>Le poste</small><b>${r.moi}</b><span>masque ${B.m4(r.l)}</span><span>passerelle ${r.gw}</span></div><div class="pli"><small>Paquet pour</small><b>${r.dst}</b></div></div>
    <svg viewBox="0 0 600 130" class="ipb-road" aria-hidden="true"><path d="M60 65H300M300 65H540" /><rect x="30" y="45" width="60" height="40" rx="8"/><rect x="245" y="45" width="110" height="40" rx="8" class="ipb-rs"/><rect x="505" y="45" width="70" height="40" rx="20" class="ipb-rg"/><text x="60" y="70">poste</text><text x="300" y="70">mon réseau</text><text x="540" y="70">sortie</text><circle cx="60" cy="65" r="9" class="p"/></svg>
    <div class="ipb-2b"><button type="button" class="btn ghost" data-c="1">Direct : c'est un voisin</button><button type="button" class="btn ghost" data-c="0">À la passerelle</button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-c]'); if (!t || b.classList.contains('fini')) return; const ok = (t.dataset.c === '1') === same; const n1 = B.f4(B.net(4, B.p4(r.moi), r.l)), n2 = B.f4(B.net(4, B.p4(r.dst), r.l));
    if (ok) { const p = $(b, '.p'), to = same ? 300 : 540; if (reduce()) p.setAttribute('cx', to); else K.tween(500, k => p.setAttribute('cx', 60 + (to - 60) * k)); }
    done(ok, ok ? `Mon réseau : <code>${n1}/${r.l}</code>. La destination, vue avec mon masque : <code>${n2}/${r.l}</code>. ${same ? 'C\'est pareil : livraison directe.' : 'C\'est différent : direction la passerelle.'}${r.w ? ' ' + r.w : ''}` : `Applique le masque ${B.m4(r.l)} aux deux adresses et compare : obtiens-tu le même réseau ?`); });
}, solve, 'Le poste ne connaît que son adresse, son masque et sa passerelle.');

// ===================================================================== 5. la table de routage : cliquer la ligne qui gagne
// opts.rounds = [{ dst, rt: [['10.10.30.0/24', '10.10.250.2'], …], w? }]
W.ipbtable = (el, o = {}, solve = () => {}) => manches(el, o.rounds, 'tab', (b, r, done) => {
  const dst = B.p4(r.dst), C = r.rt.map(x => B.cidr(x[0])); let best = -1; C.forEach((c, i) => { if (B.inNet(4, dst, c.p, c.l) && (best < 0 || c.l > C[best].l)) best = i; });
  b.innerHTML = `<p class="ipb-q">Un paquet arrive pour <b>${r.dst}</b></p><div class="ipb-rt" role="group" aria-label="Table de routage"><div class="h"><span>Réseau</span><span>Prochain saut</span></div>${r.rt.map((x, i) => `<button type="button" data-i="${i}"><code>${x[0]}</code><span>${x[1]}</span></button>`).join('')}<button type="button" data-i="-1"><code>aucune ligne</code><span>le paquet est jeté</span></button></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.classList.contains('fini')) return; const i = +t.dataset.i; if (i === best) { t.classList.add('ok'); done(true, best < 0 ? 'Aucun réseau de la table ne contient cette adresse, et il n\'y a pas de route par défaut.' : `${r.w || (C[best].l === 0 ? 'Aucune ligne précise ne convient : la route par défaut ramasse le reste.' : `<code>${r.rt[best][0]}</code> contient l'adresse, et c'est la ligne la plus précise.`)}`); return; }
    t.classList.add('ko'); done(false, i < 0 ? 'Au moins une ligne contient cette adresse. Cherche encore.' : !B.inNet(4, dst, C[i].p, C[i].l) ? `${r.rt[i][0]} va de ${B.info(C[i].p, C[i].l).net} à ${B.info(C[i].p, C[i].l).bcast} : ${r.dst} n'est pas dedans.` : 'Cette ligne contient l\'adresse, mais une autre est plus précise (masque plus long).'); });
}, solve, 'Clique la ligne que le routeur va suivre.');

// ===================================================================== 6. le gâteau : couper un réseau selon les besoins
// opts = { net: '10.10.70.0/24', parts: [['Postes', 60], …] } — les plus gros d'abord
W.ipbgateau = (el, o = {}, solve = () => {}) => {
  const N = B.cidr(o.net), tot = 2 ** (32 - N.l), base = N.p, sizes = [25, 26, 27, 28]; const P = o.parts.map(p => ({ nom: p[0], n: p[1], l: null, at: null })); let cur = 0;
  el.innerHTML = `<div class="game ipb-g gat"><p class="ipb-q">Réseau à partager : <code>${o.net}</code></p><div class="ipb-parts"></div><div class="ipb-sizes">${sizes.map(l => `<button type="button" class="btn ghost" data-l="${l}">/${l}<small>${2 ** (32 - l) - 2} machines</small></button>`).join('')}</div><div class="ipb-map"><div class="bar"></div></div><div class="ipb-ruler"><span>0</span><span>64</span><span>128</span><span>192</span><span>255</span></div><div class="gfb"></div><button type="button" class="btn ghost sm rz">Recommencer</button></div>`;
  const draw = () => { $(el, '.ipb-parts').innerHTML = P.map((p, i) => `<div class="${i === cur ? 'on' : ''} ${p.l ? 'ok' : ''}"><b>${esc(p.nom)}</b><small>${p.n} appareils</small><code>${p.l ? `${B.f4(base + BigInt(p.at))}/${p.l}` : '?'}</code></div>`).join(''); let pos = 0, h = ''; for (const p of P.filter(x => x.l)) { const s = 2 ** (32 - p.l); h += `<button type="button" tabindex="-1" class="s${P.indexOf(p) % 4}" style="flex:${s}"><b>${esc(p.nom)}</b><small>.${p.at}</small></button>`; pos = p.at + s; } if (pos < tot) h += `<span class="free" style="flex:${tot - pos}"><small>libre</small></span>`; $(el, '.bar').innerHTML = h; $$(el, '[data-l]').forEach(b => { b.disabled = cur >= P.length; }); };
  el.addEventListener('click', e => {
    if (e.target.closest('.rz')) { P.forEach(p => { p.l = p.at = null; }); cur = 0; draw(); fb(el, true, 'On repart de zéro.'); return; }
    const t = e.target.closest('[data-l]'); if (!t || t.disabled) return; const l = +t.dataset.l, p = P[cur], h = 2 ** (32 - l) - 2;
    if (h < p.n) { fb(el, false, `Trop petit : un /${l} offre ${h} machines, il en faut ${p.n}.`); return; } if (2 ** (31 - l) - 2 >= p.n) { fb(el, false, `Trop grand : un /${l + 1} suffirait. Garde la place pour les autres.`); return; }
    p.l = l; p.at = P.slice(0, cur).reduce((a, x) => a + 2 ** (32 - x.l), 0); cur++; draw(); if (cur === P.length) { const reste = tot - P.reduce((a, x) => a + 2 ** (32 - x.l), 0); fb(el, true, `<b>Tout le monde est servi.</b> Il reste ${reste} adresses libres pour plus tard. Les gros morceaux d'abord : chacun tombe pile au début d'un bloc.`); solve(); } else fb(el, true, `<b>${esc(p.nom)}</b> commence à .${p.at}. Au suivant : ${esc(P[cur].nom)}.`);
  }); draw(); fb(el, true, `Pour <b>${esc(P[0].nom)}</b>, clique le plus petit morceau qui suffit.`);
};

// ===================================================================== 7. la pince à zéros : raccourcir une adresse IPv6
// opts.rounds = ['2001:0db8:00a0:0010:0000:0000:0000:0001', …]
W.ipbzero = (el, o = {}, solve = () => {}) => manches(el, o.rounds, 'zer', (b, r, done) => {
  const G0 = r.split(':'), T = B.groups6(B.p6(r)).map(x => x.toString(16)), cut = G0.map((g, i) => g === T[i]); let bs = -1, bl = 0; for (let i = 0; i < 8;) { if (T[i] === '0') { let j = i; while (j < 8 && T[j] === '0') j++; if (j - i > bl) { bs = i; bl = j - i; } i = j; } else i++; } if (bl < 2) bs = -1; let phase = cut.every(Boolean) ? 2 : 1, end = false;
  const draw = () => { b.innerHTML = `<p class="ipb-q">${phase === 1 ? 'Étape 1 : clique chaque groupe pour retirer ses zéros de gauche' : end ? 'Forme courte' : 'Étape 2 : clique la plus longue suite de zéros'}</p><div class="ipb-g6 big">${end ? `<b class="fin">${B.f6(B.p6(r))}</b>` : G0.map((g, i) => `<button type="button" data-g="${i}" class="${cut[i] ? 'ok' : ''} ${phase === 2 && T[i] === '0' ? 'z' : ''}">${cut[i] ? T[i] : g.replace(/^(0+)(?=.)/, '<s>$1</s>')}</button>`).join('<i>:</i>')}</div>`; };
  b.addEventListener('click', e => { const t = e.target.closest('[data-g]'); if (!t || end) return; const i = +t.dataset.g; if (phase === 1) { if (cut[i]) return; cut[i] = true; if (cut.every(Boolean)) { phase = 2; if (bs < 0) { end = true; draw(); done(true, 'Pas de longue suite de zéros ici : on s\'arrête à la première règle.'); return; } fb(el, true, 'Tous les groupes sont raccourcis. Un groupe à zéro garde un seul 0.'); } draw(); return; }
    if (i >= bs && i < bs + bl) { end = true; draw(); done(true, `${bl} groupes à zéro deviennent <code>::</code>. Une seule fois, sinon on ne saurait plus combien de groupes manquent.`); } else fb(el, false, T[i] === '0' ? 'Il y a une suite de zéros plus longue ailleurs.' : 'Ce groupe n\'est pas à zéro.'); }); draw();
}, solve, 'Deux règles, toujours dans cet ordre.');

// ===================================================================== 8. mini-terminal : un vrai terminal du simulateur, avec une consigne
// opts = { scn, devs: ['PC-COM07'], goal: { t, c(L, api) }, tip?, win?, prep?(L) }
const E0 = () => B.engine;
W.ipbterm = (el, o = {}, solve = () => {}) => {
  const E = E0(), L = E.createLab({ id: 'jeu', net: B.SCN[o.scn] }); if (o.prep) { L.quiet = true; o.prep(L, B); L.quiet = false; } let done = false, cur = 0; const T = {}, U = G.Uptime;
  el.innerHTML = `<div class="game ipb-g trm"><div class="ipb-goal"><span class="d"></span><div><small>Consigne</small><b>${o.goal.t}</b>${o.tip ? `<p>${o.tip}</p>` : ''}</div></div>${o.devs.length > 1 ? `<div class="ipb-tabs" role="tablist">${o.devs.map((d, i) => `<button type="button" role="tab" data-t="${i}">${d}</button>`).join('')}</div>` : ''}<div class="ipb-tm"></div><div class="gfb"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, E.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.ipb-goal').classList.add('y'); fb(el, true, `<b>Consigne remplie.</b> ${o.win || ''}`); solve(); } };
  const open = i => { cur = i; const d = o.devs[i], m = $(el, '.ipb-tm'); $$(el, '[data-t]').forEach((x, k) => { x.classList.toggle('on', k === i); x.setAttribute('aria-selected', k === i); }); Object.values(T).forEach(t => t.hide()); m.innerHTML = ''; T[d] = T[d] || U.term.create({ E, L, name: d, banner: `${d} : terminal simulé. Rien ne peut casser.`, onCommand: check, onActivity() {} }); m.appendChild(T[d].el); T[d].show(); };
  el.addEventListener('click', e => { const t = e.target.closest('[data-t]'); if (t) open(+t.dataset.t); }); if (U && U.term) open(0); fb(el, true, 'Tape la commande, puis Entrée. Une erreur n\'abîme rien : lis le message et recommence.'); el._ipbLab = L;
};

// ===================================================================== 9. la trace pour le portfolio
// opts = { mission, aide: ['…', '…', '…'], mots: [/regex/, …] } — rien n'est envoyé, le brouillon reste dans ce navigateur
const CH = [['fait', 'Ce que j\'ai fait'], ['pourquoi', 'Pourquoi'], ['preuve', 'Comment je l\'ai vérifié']];
W.ipbtrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-btsip-trace-' + o.mission; let v = {}, ok = false; try { v = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { v = {}; }
  el.innerHTML = `<div class="game ipb-g trc">${CH.map((c, i) => `<label class="ipb-f" for="tr-${o.mission}-${c[0]}"><span>${c[1]}</span><textarea id="tr-${o.mission}-${c[0]}" rows="2" data-k="${c[0]}" placeholder="${esc(o.aide[i])}">${esc(v[c[0]] || '')}</textarea></label>`).join('')}<div class="ipb-end"><button type="button" class="btn" data-v>Garder cette trace</button><button type="button" class="btn ghost" data-c>Copier</button></div><div class="gfb"></div></div>`;
  const txt = () => CH.map(c => `${c[1]} : ${v[c[0]] || ''}`).join('\n');
  el.addEventListener('input', e => { const t = e.target.closest('[data-k]'); if (!t) return; v[t.dataset.k] = t.value; try { localStorage.setItem(key, JSON.stringify(v)); } catch (er) { /* stockage indisponible : le texte reste à l'écran */ } });
  el.addEventListener('click', e => {
    if (e.target.closest('[data-c]')) { const done = m => fb(el, true, m); try { navigator.clipboard.writeText(txt()).then(() => done('Copié. Colle-le dans ton carnet.'), () => done('Copie impossible ici : sélectionne le texte à la main.')); } catch (er) { done('Copie impossible ici : sélectionne le texte à la main.'); } return; }
    if (!e.target.closest('[data-v]')) return; const court = CH.find(c => (v[c[0]] || '').trim().length < 20); if (court) { fb(el, false, `« ${court[1]} » est trop court. Une phrase complète suffit.`); return; }
    if (/^\s*on\s/i.test(v.fait)) { fb(el, false, 'Écris « je », pas « on » : le jury veut savoir ce que <b>toi</b>, tu as fait.'); return; } if (!ok) { ok = true; solve(); } fb(el, true, '<b>Trace gardée</b> dans ce navigateur. Relis-la une fois à voix haute : c\'est déjà un début d\'oral.');
  }); fb(el, true, 'Trois phrases simples, à la première personne. Pas de mot de passe ni de nom de collègue.');
};

// ===================================================================== 10. le tableau de bord du poste : régler trois molettes
// opts.rounds = [{ q, plan: { ip, l, gw }, de: { ip, l, gw } }] : corriger la valeur fautive, sans toucher aux deux autres
W.ipbintrus = (el, o = {}, solve = () => {}) => manches(el, o.rounds, 'int', (b, r, done) => {
  const F = [['ip', 'Adresse', r.de.ip], ['l', 'Masque', B.m4(r.de.l)], ['gw', 'Passerelle', r.de.gw]]; const bad = r.bad;
  b.innerHTML = `<p class="ipb-q">${r.q}</p><div class="ipb-cmp2"><div><small>Un voisin qui marche</small>${[['Adresse', r.ok.ip], ['Masque', B.m4(r.ok.l)], ['Passerelle', r.ok.gw]].map(x => `<p><span>${x[0]}</span><code>${x[1]}</code></p>`).join('')}</div><div><small>Le poste en panne</small>${F.map(x => `<button type="button" data-f="${x[0]}"><span>${x[1]}</span><code>${x[2]}</code></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-f]'); if (!t || b.classList.contains('fini')) return; if (t.dataset.f === bad) { t.classList.add('ok'); done(true, r.w); } else { t.classList.add('ko'); done(false, r.non || 'Ce réglage-là est normal. Compare encore les deux colonnes.'); } });
}, solve, 'Clique le réglage fautif du poste en panne.');
})(typeof window !== 'undefined' ? window : globalThis);

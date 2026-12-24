/* Uptime · Durcir et vérifier la conformité — mini-jeux du cours, partie 1 : terminal guidé, trace pour le portfolio, mur de portes, lecture
   d'un document. Les autres sont dans games-audit.js. Contrat (el, opts, solve), styles .dur-g-* dans course.css.
   Les réponses se comparent toujours par index, jamais par libellé (l'application retouche la typographie des textes affichés). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const X = G.DUR;
const $ = (r, s) => r.querySelector(s);
const head = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;

// ===================================================================== 1. durterm : un vrai terminal dans la leçon, avec une consigne
// opts = { host?: 'srv-club01', srv?, avis?, t0?, user?, cwd?, sudo?: true (mot de passe déjà donné), prep?, after?, goal: { t, c(L, api) }, steps?, tip?, win?, demo }
const mkTerm = o => { const L = X.createLab({ routers: { 'poste-adm': { host: o.host, user: o.user, cwd: o.cwd } }, srv: o.srv, avis: o.avis, t0: o.t0 || X.scene.day(5), prep: o.prep, after: o.after }); return L; };
X.mkTerm = mkTerm;
W.durterm = (el, o = {}, solve = () => {}) => {
  const L = mkTerm(o); let done = false; const pw = X.HOSTS[o.host || 'poste-adm'].pw, needs = !o.nopw && /sudo/.test((o.steps || []).concat(o.demo || []).join(' '));
  el.innerHTML = `<div class="game dur-g dur-g-term"><div class="dur-g-goal"><span class="dur-g-dot" aria-hidden="true"></span><div><small>À toi, sur ${esc(o.host || 'poste-adm')}</small><b>${o.goal.t}</b>${o.steps ? `<ol class="dur-g-steps">${o.steps.map(s => `<li><code>${esc(s)}</code></li>`).join('')}</ol>` : ''}${o.tip ? `<p>${o.tip}</p>` : ''}${needs ? `<p class="dur-g-pw">Mot de passe pour <code>sudo</code> : <code>${esc(pw)}</code></p>` : ''}</div></div><div class="dur-g-tmount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.dur-g-goal').classList.add('y'); fb(el, true, `<b>Réussi.</b> ${o.win || 'Tu peux continuer à essayer des commandes ici, sans risque.'}`); solve(); } };
  const t = G.Uptime.term.create({ E: X.engine, L, name: 'poste-adm', banner: o.banner || 'Terminal d\'entraînement. Il repart à neuf à chaque visite.', onCommand: check, onActivity: () => {} });
  $(el, '.dur-g-tmount').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(el, true, 'La consigne se coche toute seule quand c\'est bon.');
  el._dur = { L, t };
};

// ===================================================================== 2. durtrace : la trace pour le portfolio (gardée dans ce navigateur seulement)
// opts = { id: 'btsdurcir-1', codes: 'B1.2.b', ex: ['fait', 'pourquoi', 'vérifié'] }
W.durtrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id; let v = ['', '', ''], done = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  const F = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié']; const uid = 'dut' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="game dur-g dur-g-trace"><p class="dur-g-tnote">Compétence travaillée : <b>${o.codes}</b>. Écris une phrase par case, comme si tu l'expliquais à un jury.</p>${F.map((f, i) => `<label for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="dur-g-act"><button type="button" class="btn ghost sm" data-ex>Voir un exemple</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn sm" data-save>Garder ma trace</button></div><div class="dur-g-ex" hidden>${o.ex.map((x, i) => `<p><b>${F[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`;
  const read = () => [...el.querySelectorAll('textarea')].map(t => t.value.trim());
  el.addEventListener('click', e => { if (e.target.closest('[data-ex]')) { const x = $(el, '.dur-g-ex'); x.hidden = !x.hidden; return; } const t = read(); if (e.target.closest('[data-copy]')) { const s = F.map((f, i) => `${f} : ${t[i]}`).join('\n'); const p = navigator.clipboard && navigator.clipboard.writeText(s); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), () => fb(el, false, 'La copie est bloquée par le navigateur. Sélectionne le texte à la main.')); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(x => x.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); el.querySelector(`[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!done) { done = true; solve(); } });
  fb(el, true, 'Trois phrases suffisent. Pas de mot de passe ni de donnée personnelle dans une trace.');
};

// ===================================================================== 3. durportes : ouvrir et fermer les portes d'un serveur selon les vrais besoins
// opts = { rounds: [{ q, besoins: [texte], portes: [[port, nom, besoin 0|1, pourquoi]], w }] } ; toutes les portes sont ouvertes au départ
W.durportes = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, st = [], wait = false, done = false;
  el.innerHTML = '<div class="game dur-g"><div class="dur-g-q"></div><ul class="dur-g-need"></ul><div class="dur-g-wall" role="group" aria-label="Portes du serveur"></div><div class="dur-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const init = () => { st = R[ri].portes.map(() => true); wait = false; };
  const draw = () => { const r = R[ri]; $(el, '.dur-g-q').innerHTML = head(ri, R.length, r.q); $(el, '.dur-g-need').innerHTML = r.besoins.map(b => `<li>${b}</li>`).join('');
    $(el, '.dur-g-wall').innerHTML = r.portes.map(([p, n], i) => `<button type="button" data-p="${i}" class="${st[i] ? 'o' : 'f'}" aria-pressed="${st[i]}" aria-label="Port ${p}, ${n}, ${st[i] ? 'ouvert' : 'fermé'}"><i aria-hidden="true"></i><b>${p}</b><small>${n}</small><em>${st[i] ? 'ouvert' : 'fermé'}</em></button>`).join('');
    $(el, '.dur-g-act').innerHTML = done ? '' : wait ? '<button type="button" class="btn sm" data-next>Serveur suivant</button>' : '<button type="button" class="btn sm" data-ok>Contrôler ce serveur</button>'; };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (b && !wait && !done) { const i = +b.dataset.p; st[i] = !st[i]; draw(); $(el, `[data-p="${i}"]`).focus(); return; } if (e.target.closest('[data-next]')) { ri++; init(); draw(); fb(el, true, 'Ferme tout ce dont personne n\'a besoin.'); return; }
    if (!e.target.closest('[data-ok]')) return; const r = R[ri], k = r.portes.findIndex((p, i) => st[i] !== !!p[2]); if (k >= 0) { const p = r.portes[k]; fb(el, false, st[k] ? `Le port ${p[0]} est encore ouvert. ${p[3]}` : `Quelqu'un est bloqué : le port ${p[0]} est fermé. ${p[3]}`); return; }
    if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>Juste ce qu'il faut.</b> ${r.w}`); if (done) solve(); });
  init(); draw(); fb(el, true, 'Clique une porte pour la fermer ou la rouvrir, puis contrôle.');
};

// ===================================================================== 4. durlire : trouver, dans un document, la ligne qui répond
// opts = { titre, lignes: [texte], mono?, rounds: [{ q, a: index, w, no? }] } ; chaque manche peut avoir son propre document ; mono : sortie de terminal
W.durlire = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, wait = false, done = false; el.innerHTML = '<div class="game dur-g"><div class="dur-g-q"></div><div class="dur-g-doc" role="group" aria-label="Document"></div><div class="dur-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const doc = () => R[ri].lignes || o.lignes;
  const draw = () => { const r = R[ri]; $(el, '.dur-g-q').innerHTML = head(ri, R.length, r.q); $(el, '.dur-g-doc').classList.toggle('mono', !!(r.lignes ? r.mono : o.mono)); $(el, '.dur-g-doc').innerHTML = `<div class="t">${r.titre || o.titre || 'Document'}</div>` + doc().map((l, i) => `<button type="button" data-i="${i}" class="${(wait || done) && i === r.a ? 'y' : ''}">${l}</button>`).join(''); $(el, '.dur-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Question suivante</button>' : ''; };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; draw(); fb(el, true, 'Clique la ligne qui répond.'); return; } const b = e.target.closest('[data-i]'); if (!b || wait || done) return; const r = R[ri]; if (+b.dataset.i !== r.a) { fb(el, false, (r.no && r.no[b.dataset.i]) || 'Cette ligne parle d\'autre chose. Relis la question.'); return; } if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>C'est cette ligne.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Clique la ligne qui répond.');
};
})(typeof window !== 'undefined' ? window : globalThis);

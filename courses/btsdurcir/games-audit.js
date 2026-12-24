/* Uptime · Durcir et vérifier la conformité — mini-jeux du cours, partie 2 : matrice de priorité, comparaison de versions, fenêtre
   d'exposition, couches de protection. Styles .dur-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const head = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;

// ===================================================================== 5. durmatrice : poser chaque faille dans la bonne case (grave ou non, atteignable ou non)
// opts.items = [{ t, d, g: 0|1, a: 0|1, w }]
const CASES = [[1, 1, 'P1', '7 jours'], [1, 0, 'P2', '30 jours'], [0, 1, 'P2', '30 jours'], [0, 0, 'P3', '90 jours']];
W.durmatrice = (el, o = {}, solve = () => {}) => {
  const I = o.items; let sel = 0, done = false; const ou = I.map(() => -1);
  el.innerHTML = '<div class="game dur-g"><div class="dur-g-cards" role="group" aria-label="Failles à placer"></div><div class="dur-g-mx"><span class="h1">Atteignable par le réseau, sans compte</span><span class="h2">Pas atteignable directement</span><span class="v1">Grave</span><span class="v2">Moins grave</span><div class="cells"></div></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => {
    $(el, '.dur-g-cards').innerHTML = I.map((x, i) => ou[i] >= 0 ? '' : `<button type="button" data-c="${i}" class="${i === sel ? 'on' : ''}" aria-pressed="${i === sel}"><b>${x.t}</b><small>${x.d}</small></button>`).join('') || '<p>Tout est placé.</p>';
    $(el, '.cells').innerHTML = CASES.map(([, , p, d], k) => `<button type="button" data-k="${k}" class="${p.toLowerCase()}" aria-label="Case ${p}, ${CASES[k][0] ? 'grave' : 'moins grave'}, ${CASES[k][1] ? 'atteignable' : 'pas atteignable'}"><em>${p}<small>${d}</small></em>${I.map((x, i) => ou[i] === k ? `<span>${x.t}</span>` : '').join('')}</button>`).join(''); };
  el.addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (c) { sel = +c.dataset.c; draw(); $(el, `[data-c="${sel}"]`).focus(); return; } const k = e.target.closest('[data-k]'); if (!k || done) return; const x = I[sel], [g, a] = CASES[+k.dataset.k]; if (g !== x.g || a !== x.a) { fb(el, false, g !== x.g ? (x.g ? 'Regarde la note : 7,0 et plus, c\'est grave.' : 'Regarde la note : en dessous de 7,0, elle va dans la rangée du bas.') : (x.a ? 'Un inconnu peut l\'atteindre par le réseau : relis la description.' : 'Il faut déjà un compte, ou être sur la machine : ce n\'est pas atteignable directement.')); return; }
    ou[sel] = +k.dataset.k; const n = ou.findIndex(z => z < 0); if (n < 0) { done = true; draw(); fb(el, true, `<b>Ton plan est en ordre.</b> ${x.w}`); solve(); } else { sel = n; draw(); fb(el, true, `<b>Bien placé.</b> ${x.w}`); } });
  draw(); fb(el, true, 'Choisis une faille, puis sa case.');
};

// ===================================================================== 6. durversion : comparer la version installée et la version corrigée, morceau par morceau
// opts.rounds = [{ p, i: installée | null, f: corrigée par Debian, avis: version amont, a: 0 concerné | 1 corrigé | 2 non concerné, w }]
const REP = ['Concerné : à corriger', 'Déjà corrigé', 'Pas concerné'];
const morceaux = (a, b) => { const A = a.split(/(?<=[-+~.:])/), B = (b || '').split(/(?<=[-+~.:])/); return A.map((x, i) => `<span class="${B.length && x !== B[i] ? 'd' : ''}">${esc(x)}</span>`).join(''); };
W.durversion = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, wait = false, done = false; el.innerHTML = '<div class="game dur-g"><div class="dur-g-q"></div><div class="dur-g-ver"></div><div class="dur-g-act"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri], fin = wait || done; $(el, '.dur-g-q').innerHTML = head(ri, R.length, `Un avis parle de <b>${r.p}</b>. Es-tu concerné ?`); $(el, '.dur-g-ver').innerHTML = `<dl><div><dt>L'avis dit : corrigé à partir de</dt><dd><code>${esc(r.avis)}</code></dd></div><div><dt>Le bulletin Debian dit : corrigé dans</dt><dd><code>${fin && r.i ? morceaux(r.f, r.i) : esc(r.f)}</code></dd></div><div class="moi"><dt>Installé sur ton serveur</dt><dd><code>${r.i ? (fin ? morceaux(r.i, r.f) : esc(r.i)) : '&lt;none&gt;'}</code></dd></div></dl>`;
    $(el, '.dur-g-act').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Avis suivant</button>' : done ? '' : REP.map((t, k) => `<button type="button" class="btn ghost sm" data-r="${k}">${t}</button>`).join(''); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; draw(); fb(el, true, 'Compare avec la version de Debian, pas avec celle de l\'éditeur.'); return; } const b = e.target.closest('[data-r]'); if (!b || wait || done) return; const r = R[ri]; if (+b.dataset.r !== r.a) { fb(el, false, !r.i ? 'Regarde la dernière ligne : aucune version n\'est installée.' : r.a === 1 ? 'Compare les deux dernières lignes caractère par caractère, sans regarder la première.' : 'La version installée s\'arrête avant celle qui contient le correctif.'); return; } if (ri < R.length - 1) wait = true; else done = true; draw(); fb(el, true, `<b>${REP[r.a]}.</b> ${r.w}`); if (done) solve(); });
  draw(); fb(el, true, 'Compare avec la version de Debian, pas avec celle de l\'éditeur.');
};

// ===================================================================== 7. durfenetre : combien de jours un serveur reste-t-il exposé ?
// Trois réglages ; exposition = attente avant de lire l'avis + délai pour installer + attente avant le redémarrage du service. But : 7 jours ou moins, sans veille de nuit.
const LECT = [[0, 'Jour et nuit', 'une personne de garde en permanence'], [1, 'Chaque matin ouvré', 'dix minutes de lecture'], [7, 'Chaque lundi', 'une réunion par semaine'], [30, 'Une fois par mois', 'avec le reste']];
const INST = [[1, 'Automatique, la nuit', 'les correctifs de sécurité seulement'], [4, 'À la main, sous 4 jours', 'après un essai'], [21, 'Au prochain créneau', 'un mardi sur trois']];
const REDE = [[0, 'Tout de suite', 'le service redémarre dans la foulée'], [14, 'Quand quelqu\'un y pense', 'correctif installé, ancienne version en marche']];
W.durfenetre = (el, o = {}, solve = () => {}) => {
  const s = { l: 3, i: 2, r: 1 }; let done = false; const G3 = [['l', 'Lire les avis', LECT], ['i', 'Installer le correctif', INST], ['r', 'Relancer le service', REDE]];
  el.innerHTML = '<div class="game dur-g"><div class="dur-g-fen"></div><div class="dur-g-line3" aria-hidden="true"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const j = [LECT[s.l][0], INST[s.i][0], REDE[s.r][0]], tot = j[0] + j[1] + j[2]; $(el, '.dur-g-fen').innerHTML = G3.map(([k, t, O]) => `<fieldset><legend>${t}</legend>${O.map(([, n, d], i) => `<button type="button" data-s="${k}:${i}" class="${s[k] === i ? 'on' : ''}" aria-pressed="${s[k] === i}"><b>${n}</b><small>${d}</small></button>`).join('')}</fieldset>`).join('');
    $(el, '.dur-g-line3').innerHTML = `<div class="bar">${['a', 'b', 'c'].map((c, i) => j[i] ? `<i class="${c}" style="flex:${j[i]}">${j[i]} j</i>` : '').join('')}<i class="reste" style="flex:${Math.max(1, 65 - tot)}"></i></div><p><b>${tot} jour${tot > 1 ? 's' : ''}</b> au pire entre la publication de la faille et la vraie protection</p>`;
    if (tot <= 7 && s.l !== 0) { if (!done) { done = true; solve(); } fb(el, true, `<b>${tot} jours, sans réveiller personne.</b> ${o.win || ''}`); } else if (s.l === 0 && tot <= 7) fb(el, false, 'Le compte y est, mais Aurora n\'a pas d\'équipe de nuit. Trouve plus simple.'); else fb(el, true, `But : 7 jours au plus. ${s.r ? 'Un correctif installé mais pas chargé ne protège de rien.' : s.l > 1 ? 'Pendant que l\'avis attend d\'être lu, l\'attaquant, lui, l\'a lu.' : 'Le délai d\'installation pèse encore trop.'}`); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; const [k, i] = b.dataset.s.split(':'); s[k] = +i; draw(); $(el, `[data-s="${k}:${i}"]`).focus(); }); draw();
};

// ===================================================================== 8. durcouches : cinq protections, quatre attaques, un budget
// Chaque attaque doit rencontrer au moins deux protections. Budget : 4 protections actives.
const PROT = [['cle', 'SSH par clé seulement'], ['maj', 'Correctifs automatiques'], ['fw', 'Pare-feu local, refus par défaut'], ['droit', 'Droits stricts sur les fichiers'], ['page', 'Page « accès interdit » très impressionnante']];
const ATT = [['Un robot essaie dix mille mots de passe', ['cle', 'fw'], 'la clé rend l\'essai inutile, le pare-feu limite SSH au réseau d\'administration'], ['Une faille de nginx est publiée', ['maj', 'droit'], 'le correctif arrive seul ; en attendant, le programme pris ne lit pas les secrets'], ['Un prestataire laisse tourner un outil de test', ['fw', 'droit'], 'le port n\'est pas joignable, et l\'outil ne lit pas tout'], ['Un mot de passe d\'employé a fuité', ['cle', 'droit'], 'il ne sert pas pour SSH, et le compte voit peu de choses']];
W.durcouches = (el, o = {}, solve = () => {}) => {
  const on = new Set(); let done = false; el.innerHTML = '<div class="game dur-g"><div class="dur-g-prot" role="group" aria-label="Protections"></div><div class="dur-g-att"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { $(el, '.dur-g-prot').innerHTML = PROT.map(([k, t]) => `<button type="button" data-k="${k}" class="${on.has(k) ? 'on' : ''}" aria-pressed="${on.has(k)}">${t}</button>`).join('') + `<span>${on.size} sur 4</span>`; const N = ATT.map(([t, p, w]) => [t, p.filter(x => on.has(x)).length, w]); $(el, '.dur-g-att').innerHTML = N.map(([t, n, w]) => `<div class="n${n}"><b>${t}</b><span aria-hidden="true"><i></i><i></i></span><small>${n === 2 ? w : n ? 'une seule barrière : si elle cède, plus rien' : 'rien ne l\'arrête'}</small></div>`).join('');
    if (N.every(x => x[1] === 2)) { if (!done) { done = true; solve(); } fb(el, true, `<b>Deux barrières partout.</b> ${o.win || ''}`); } else fb(el, true, 'But : deux barrières devant chaque attaque, avec quatre protections au plus.'); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; if (on.has(k)) on.delete(k); else if (on.size >= 4) { fb(el, false, 'Quatre au plus. Retire-en une d\'abord : laquelle n\'arrête personne ?'); return; } else on.add(k); draw(); $(el, `[data-k="${k}"]`).focus(); }); draw();
};
})(typeof window !== 'undefined' ? window : globalThis);

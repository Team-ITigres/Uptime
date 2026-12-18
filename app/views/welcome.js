/* Uptime — premier lancement : une séquence d'ouverture en quatre écrans.
   1. le battement « uptime » se dessine ; 2. il parcourt la carte du parcours et allume les 43 cours ;
   3. la méthode + le prénom ; 4. l'objectif de rythme (15 / 30 / 45 min), stocké dans le profil (P.goal). */
(function (G) {
'use strict';
const U = G.Uptime, M = U.model, esc = U.esc;

const GOALS = [
  [15, 'Tranquille', 'Un chapitre court ou une révision par jour.'],
  [30, 'Régulier', 'Un chapitre et une mission, le bon rythme pour avancer.'],
  [45, 'Intensif', 'Pour boucler une phase avant sa certification.'],
];

// Carte du parcours : le signal traverse les 5 phases de gauche à droite ; un nœud par cours (teinte du domaine),
// un losange par jalon de certification. L'onde s'amplifie au fil du parcours. Le tracé allume les cours un par un.
function mapSVG() {
  const CAT = U.catalog, W = 1000, H = 370, R = U.art.rng('uptime-map'), x0 = 24, x1 = W - 24;
  const seq = []; CAT.phases.forEach((p, k) => { CAT.courses.filter(c => c.phase === p.id).forEach(c => seq.push({ c, k })); if (p.cert) seq.push({ cert: p.cert, k }); });
  // largeur de bande : au moins 6 unités, pour que les petites phases restent lisibles
  const units = CAT.phases.map((p, k) => Math.max(6, seq.filter(n => n.k === k).length)), tot = units.reduce((a, b) => a + b, 0);
  let acc = x0; const bands = CAT.phases.map((p, k) => { const w = units[k] / tot * (x1 - x0), z = { p, a: acc, b: acc + w }; acc += w; return z; });
  seq.forEach((n, i) => { const z = bands[n.k], mine = seq.filter(m => m.k === n.k), j = mine.indexOf(n), t = i / (seq.length - 1);
    n.x = z.a + (j + .5) / mine.length * (z.b - z.a); n.y = 178 + Math.sin(i * .62) * (24 + 80 * t) + (n.cert ? 0 : (R() - .5) * 24); });
  let d = `M${seq[0].x.toFixed(1)},${seq[0].y.toFixed(1)}`;
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1], b = seq[i], p0 = seq[i - 2] || a, p3 = seq[i + 1] || b;
    d += `C${(a.x + (b.x - p0.x) / 6).toFixed(1)},${(a.y + (b.y - p0.y) / 6).toFixed(1)} ${(b.x - (p3.x - a.x) / 6).toFixed(1)},${(b.y - (p3.y - a.y) / 6).toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
  }
  const T = 3.2;
  const dots = seq.map((n, i) => {
    const dl = (.35 + i / (seq.length - 1) * T).toFixed(2), at = `transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})"`;
    if (n.cert) return `<g ${at}><g class="wm-cert" style="animation-delay:${dl}s"><path d="M0 ${(34 - n.y).toFixed(1)}V-14" class="wm-lead"/><rect x="-9" y="-9" width="18" height="18" rx="4" transform="rotate(45)"/><text x="-6" y="${(30 - n.y).toFixed(1)}" text-anchor="end">${esc(n.cert.name)}</text></g></g>`;
    const hue = M.dom(n.c.dom).hue, rd = n.c.status === 'ready';
    return `<g ${at}><g class="wm-n u-h ${rd ? 'r' : ''}" style="--h:${hue};animation-delay:${dl}s"><title>${esc(n.c.title)}</title>${rd ? '<circle r="14" class="wm-halo"/>' : ''}<circle r="${rd ? 7.5 : 5.5}" class="wm-dot"/></g></g>`;
  }).join('');
  const zones = bands.map((z, k) => `<rect x="${(z.a + 3).toFixed(1)}" y="8" width="${(z.b - z.a - 6).toFixed(1)}" height="${H - 16}" rx="18" class="wm-zone ${k % 2 ? 'alt' : ''}"/>`).join('');
  U.welcome.bands = bands.map(z => ((z.b - z.a) / W * 100).toFixed(3));
  return `<svg class="u-wl-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Carte du parcours : ${CAT.phases.length} phases, ${CAT.courses.length} cours">${zones}<path d="${d}" class="wm-track"/><path d="${d}" class="wm-sig" pathLength="1" style="animation-duration:${T}s"/>${dots}</svg>`;
}

U.welcome = () => {
  const CAT = U.catalog, S = U.store;
  const ov = document.createElement('div'); ov.className = 'u-welcome'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Bienvenue dans Uptime');
  let step = 0, goal = [15, 30, 45].includes(S.P.goal) ? S.P.goal : 15, name = S.P.name || '';
  const nReady = CAT.courses.filter(c => c.status === 'ready').length;
  const word = 'uptime'.split('').map((ch, i) => `<span style="animation-delay:${(1.5 + i * .06).toFixed(2)}s">${ch}</span>`).join('');
  const steps = [
    () => `<div class="u-wl-s s0"><div class="u-wl-beat" aria-hidden="true"><svg viewBox="0 0 1000 160" preserveAspectRatio="xMidYMid meet"><path d="M0 92H330l22-58 34 112 26-86 18 32h570" class="u-wl-line" pathLength="1"/><circle cx="960" cy="92" r="11" class="u-wl-dot"/><circle cx="960" cy="92" r="11" class="u-wl-ping"/></svg></div>
      <h1 class="u-wl-word" aria-label="uptime">${word}</h1><p class="u-wl-tag">${esc(CAT.tagline)}</p>
      <p class="u-wl-p">Réseau, identité, sécurité, cloud, pilotage : un parcours complet en cours courts et interactifs. Chaque notion acquise passe au vert.</p>${acct()}</div>`,
    () => `<div class="u-wl-s s1"><h2>Ton parcours, du socle réseau au rôle de responsable.</h2>
      <div class="u-wl-kpi"><span><b class="u-num">${CAT.phases.length}</b>phases</span><span><b class="u-num">${CAT.domains.length}</b>domaines</span><span><b class="u-num">${CAT.courses.length}</b>cours</span><span><b class="u-num">${CAT.phases.filter(p => p.cert).length}</b>certifications</span></div>
      <div class="u-wl-mapw">${mapSVG()}<div class="u-wl-phs" style="grid-template-columns:${U.welcome.bands.map(w => `${w}fr`).join(' ')}">${CAT.phases.map(p => `<div><b><i class="u-num">${p.n}</i><span>${esc(p.name)}</span></b><small>${esc(p.when)}</small></div>`).join('')}</div></div>
      <div class="u-wl-doms">${CAT.domains.map(d => `<span class="u-h" style="--h:${d.hue}"><i class="u-dot"></i>${esc(d.short)}</span>`).join('')}</div>
      <p class="u-wl-p sm">Les points pleins sont jouables dès aujourd'hui (${nReady}), les autres arrivent au fil des mois. Chaque losange est un jalon de certification.</p></div>`,
    () => `<div class="u-wl-s s2"><h2>Apprendre en manipulant.</h2><div class="u-wl-how">
      <div><span>${U.icon('play')}</span><b>Une idée par écran</b><p>Exposés courts, questions, paris d'intuition sans pénalité, mini-jeux à manipuler.</p></div>
      <div><span>${U.icon('terminal')}</span><b>Des équipements simulés</b><p>Terminaux IOS, consoles cloud : tu configures, le simulateur vérifie en direct.</p></div>
      <div><span>${U.icon('memory')}</span><b>Une mémoire qui tient</b><p>Les notions reviennent juste avant l'oubli : 1, 2, 4, 8, 16 puis 32 jours.</p></div></div>
      <label class="u-field u-wl-name"><span>Comment t'appelles-tu ? <small>facultatif</small></span><input type="text" maxlength="30" placeholder="Ton prénom" autocomplete="given-name" value="${esc(name)}"></label></div>`,
    () => `<div class="u-wl-s s3"><h2>${name ? `${esc(name)}, quel` : 'Quel'} rythme te va ?</h2><p class="u-wl-p">Ton plan du jour s'adapte à ce temps, et l'anneau de l'accueil se remplit avec l'XP gagnée. Tu pourras le changer dans ton profil.</p>
      <div class="u-wl-goals" role="radiogroup" aria-label="Objectif quotidien">${GOALS.map(([m, t, dsc]) => `<button type="button" role="radio" class="u-wl-goal" data-goal="${m}" aria-checked="${m === goal}" tabindex="${m === goal ? 0 : -1}">
        <svg viewBox="0 0 64 64" class="u-wl-clock" aria-hidden="true"><circle cx="32" cy="32" r="26" class="bg"/><path d="M32 6A26 26 0 ${m > 30 ? 1 : 0} 1 ${(32 + 26 * Math.sin(m / 60 * 2 * Math.PI)).toFixed(2)} ${(32 - 26 * Math.cos(m / 60 * 2 * Math.PI)).toFixed(2)}" class="fg"/><circle cx="32" cy="32" r="3" class="c"/></svg>
        <b><span class="u-num">${m}</span> min</b><em>${t}</em><small>${dsc}</small><span class="u-wl-xp">${U.icon('bolt')}${m * 8} XP par jour</span></button>`).join('')}</div></div>`,
  ];
  const labels = ['Découvrir le parcours', 'Continuer', 'Continuer', 'Allumer le signal'];
  // Serveur de comptes (http(s) seulement) : au premier écran, créer un compte, se connecter ou continuer en invité.
  const AC = U.account, offer = () => AC && AC.mode === 'guest' && !AC.expired;
  function acct() {
    if (!offer()) return '';
    if (AC.api !== 'ok') return '<p class="u-wl-p sm u-wl-acct-off">Comptes indisponibles pour le moment : tu peux tout utiliser en invité, sans enregistrement de ta progression.</p>';
    return '<div class="u-wl-acct"><button type="button" class="btn big go" data-acct="register">Créer un compte</button><button type="button" class="btn big ghost" data-acct="login">Se connecter</button></div><p class="u-wl-p sm u-wl-acct-note">Sans compte, tu peux tout utiliser, mais ta progression ne sera pas enregistrée.</p>';
  }
  const guestNext = () => step === 0 && offer() && AC.api === 'ok';
  const render = () => {
    ov.dataset.step = step;
    ov.innerHTML = `<div class="u-wl-bg" aria-hidden="true"></div><div class="u-wl-c">${steps[step]()}<div class="u-wl-nav"><div class="u-wl-dots" aria-label="Étape ${step + 1} sur ${steps.length}">${steps.map((_, i) => `<i class="${i === step ? 'on' : i < step ? 'y' : ''}"></i>`).join('')}</div>
      ${step ? '<button type="button" class="btn ghost" data-back>Retour</button>' : '<button type="button" class="lnk" data-skip>Passer</button>'}<button type="button" class="btn big ${guestNext() ? 'ghost' : 'go'}" data-next>${guestNext() ? 'Continuer en invité' : labels[step]}${U.icon('arrow')}</button></div></div>`;
    U.typo(ov);
    const b = U.$('[data-acct]', ov) || U.$('[data-next]', ov); setTimeout(() => (U.$('input', ov) || U.$('[aria-checked=true]', ov) || b).focus({ preventScroll: true }), 60);
  };
  const keepName = () => { const i = U.$('input', ov); if (i) name = i.value.trim().slice(0, 30); };
  const finish = () => {
    off(); keepName(); S.P.name = name; S.P.goal = goal; S.P.onboarded = true; S.save(true);
    ov.classList.add('out'); setTimeout(() => ov.remove(), 600); U.sfx.up(); U.route();
  };
  // Compte créé ou ouvert depuis cet écran : un compte déjà accueilli ferme la séquence, sinon elle continue
  // (le pseudo devient le prénom proposé).
  const off = U.on('account', () => {
    if (!ov.isConnected) { off(); return; }
    if (AC.mode !== 'account') return;
    if (S.P.onboarded) { off(); ov.classList.add('out'); setTimeout(() => ov.remove(), 600); U.route(); return; }
    name = S.P.name || name; goal = [15, 30, 45].includes(S.P.goal) ? S.P.goal : goal; if (step === 0) step = 1; render();
  });
  const pick = m => { goal = m; U.$$('[data-goal]', ov).forEach(x => { const on = +x.dataset.goal === m; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; if (on) x.focus({ preventScroll: true }); }); U.sfx.tap(); };
  ov.addEventListener('click', e => {
    const g = e.target.closest('[data-goal]'); if (g) { pick(+g.dataset.goal); return; }
    if (e.target.closest('[data-next]')) { keepName(); if (step === steps.length - 1) finish(); else { step++; U.sfx.next(); render(); } }
    else if (e.target.closest('[data-back]')) { keepName(); step--; render(); }
    else if (e.target.closest('[data-skip]')) finish();
  });
  ov.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); keepName(); step++; U.sfx.next(); render(); }
    else if (e.key === 'Escape') finish();
    else if (e.target.closest && e.target.closest('[data-goal]') && /^Arrow/.test(e.key)) { e.preventDefault(); const L = [15, 30, 45], i = L.indexOf(goal), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1; pick(L[(i + d + 3) % 3]); }
  });
  document.body.appendChild(ov); render();
};
})(window);

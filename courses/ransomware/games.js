/* Uptime · Anatomie d'un rançongiciel — mini-jeux propres au cours (contrat (el, opts, solve)). Styles .rw-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT;
const { fb, shuffle, esc, reduce } = K;
const $ = (r, s) => r.querySelector(s);
const ICO = { lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>', group: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/>', pc: '<rect x="3" y="5" width="18" height="11" rx="2"/><path d="M8 20h8M12 16v4"/>', skull: '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3h9v-3c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/>', disk: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/>', cloud: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>', tape: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="8.5" cy="12" r="2"/><circle cx="15.5" cy="12" r="2"/>', check: '<path d="M5 12.5l4.5 4.5L19 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/>' };
const ic = n => `<svg class="rw-g-ic" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`;
const sleep = ms => new Promise(r => setTimeout(r, reduce() ? 0 : ms));

// ===================================================================== 1. Où couper ? (la chaîne d'attaque face à des contrôles)
const STAGES = [['access', 'Accès initial'], ['creds', 'Vol d\'identifiants'], ['lateral', 'Mouvement latéral'], ['priv', 'Admin du domaine'], ['backup', 'Sauvegardes détruites'], ['impact', 'Chiffrement']];
const CTRL = [
  { id: 'mfa', t: 'MFA sur le VPN et le cloud', stops: { vpn: 'access' }, w: 'Coupe l\'entrée par mot de passe deviné. Rien contre une faille du pare-feu ou un poste piégé.' },
  { id: 'patch', t: 'Correctifs du pare-feu sous 72 h', stops: { vuln: 'access' }, w: 'Ferme la faille connue. Inutile si l\'attaquant a un mot de passe.' },
  { id: 'aware', t: 'Sensibilisation à l\'hameçonnage', stops: {}, w: 'Réduit le nombre de clics, ne les supprime jamais : une seule personne suffit.' },
  { id: 'edr', t: 'EDR partout + alertes traitées', stops: { vpn: 'creds', phish: 'creds', vuln: 'creds' }, w: 'La lecture de LSASS est détectée et traitée : l\'attaquant est repéré avant d\'aller plus loin.' },
  { id: 'tier', t: 'Tiering des comptes d\'administration', stops: { vpn: 'priv', phish: 'priv', vuln: 'priv' }, w: 'Aucun secret d\'administrateur du domaine ne traîne sur un serveur ordinaire.' },
  { id: 'immut', t: 'Sauvegardes immuables hors domaine', stops: { vpn: 'backup', phish: 'backup', vuln: 'backup' }, w: 'L\'attaque va au bout, mais tu restaures : l\'impact devient récupérable.', soft: true },
];
const VARIANTS = [['vpn', 'Compte VPN sans MFA'], ['phish', 'Pièce jointe piégée'], ['vuln', 'Faille du pare-feu exposé']];
W.rwCut = (el, o = {}, solve = () => {}) => {
  const budget = o.budget || 3; const pick = new Set(); let running = false, done = false;
  el.innerHTML = `<div class="game rw-g rw-g-cut"><div class="rw-g-ctrls"><h5>Tes contrôles · ${budget} au maximum</h5><div class="rw-g-pool"></div></div><div class="rw-g-lanes"></div><div class="rw-g-act"><button type="button" class="btn rw-g-go">Lancer les trois attaques</button></div><div class="gfb"></div></div>`;
  const draw = (state = {}) => {
    $(el, '.rw-g-pool').innerHTML = CTRL.map(c => `<button type="button" class="chip rw-g-c ${pick.has(c.id) ? 'on' : ''}" data-c="${c.id}" aria-pressed="${pick.has(c.id)}">${ic('shield')}${esc(c.t)}</button>`).join('');
    $(el, '.rw-g-lanes').innerHTML = VARIANTS.map(([v, t]) => { const s = state[v] || {}; return `<div class="rw-g-lane ${s.res || ''}"><b>${esc(t)}</b><ol>${STAGES.map(([k, lab], i) => `<li class="${s.at > i ? 'pass' : ''} ${s.at === i ? 'here' : ''} ${s.stop === k ? 'stop' : ''}"><span>${esc(lab)}</span></li>`).join('')}</ol><em>${s.msg || ''}</em></div>`; }).join('');
  };
  const run = async () => {
    if (running || !pick.size) { if (!pick.size) fb(el, false, 'Choisis au moins un contrôle.'); return; }
    running = true; $(el, '.rw-g-go').disabled = true; const state = {}; const chosen = CTRL.filter(c => pick.has(c.id));
    for (let i = 0; i < STAGES.length; i++) {
      for (const [v] of VARIANTS) { const s = state[v] = state[v] || { at: 0 }; if (s.res) continue; const k = STAGES[i][0]; const c = chosen.find(x => x.stops[v] === k); s.at = i; if (c) { s.stop = k; s.res = c.soft ? 'soft' : 'ok'; const lc = t => /^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1); s.msg = c.soft ? 'Récupérable : ' + lc(c.t) : 'Stoppée par : ' + lc(c.t); } else if (i === STAGES.length - 1) { s.res = 'ko'; s.at = i + 1; s.msg = 'Chiffrement, sans sauvegarde.'; } }
      draw(state); await sleep(420);
    }
    running = false; $(el, '.rw-g-go').disabled = false;
    const stopped = VARIANTS.filter(([v]) => state[v].res === 'ok').length, soft = VARIANTS.filter(([v]) => state[v].res === 'soft').length;
    if (stopped === 3 && pick.has('immut')) { done = true; fb(el, true, `<b>Les trois attaques échouent, et tu as un filet.</b> Les contrôles placés au milieu de la chaîne (identifiants, privilèges) protègent contre <i>toutes</i> les entrées à la fois ; les sauvegardes immuables couvrent ce qui passerait quand même.`); solve(); }
    else if (stopped + soft === 3) fb(el, true, `<b>${stopped} attaque(s) stoppée(s), ${soft} récupérable(s).</b> ${pick.has('immut') ? 'Remplace un contrôle d\'entrée par un contrôle plus profond pour tout arrêter.' : 'Et si un contrôle échoue ? Garde un filet : la restauration.'}`);
    else fb(el, false, `<b>${3 - stopped - soft} attaque(s) vont jusqu'au chiffrement.</b> Un contrôle d'accès initial ne protège que d'une seule porte d'entrée. Cherche ce qui sert à <i>toutes</i> les attaques.`);
  };
  el.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b && !running) { const id = b.dataset.c; if (pick.has(id)) pick.delete(id); else if (pick.size < budget) pick.add(id); else { fb(el, false, `${budget} contrôles au maximum : ton budget est limité.`); return; } const c = CTRL.find(x => x.id === id); fb(el, true, pick.has(id) ? `<b>${esc(c.t)}.</b> ${c.w}` : 'Retiré.'); draw(); } if (e.target.closest('.rw-g-go')) run(); });
  draw(); fb(el, true, `Trois attaquants, trois portes d'entrée différentes. Choisis jusqu'à ${budget} contrôles, puis lance les attaques.`);
};

// ===================================================================== 2. Coupe le graphe (coupe minimale vers Admins du domaine)
const MC = [
  { t: 'Un serveur, une session', budget: 1, n: { DU: ['Utilisateurs du domaine', 20, 60, 'group'], S1: ['SRV-MAINT01', 200, 60, 'pc'], A: ['adm-thomas', 380, 60, 'user'], DA: ['Admins du domaine', 560, 60, 'group'] },
    e: [['DU', 'S1', 'AdminTo'], ['S1', 'A', 'HasSession'], ['A', 'DA', 'MemberOf', true]], why: 'Les deux coupes valent : retirer le droit admin local (LAPS) ou interdire la session Tier 0 sur un Tier 1. L\'appartenance de Thomas aux Admins du domaine est légitime.' },
  { t: 'Deux chemins, un goulot', budget: 1, n: { DU: ['Utilisateurs du domaine', 20, 30, 'group'], H: ['Support-N1', 20, 150, 'group'], S1: ['SRV-MAINT01', 220, 30, 'pc'], A: ['adm-thomas', 400, 90, 'user'], DA: ['Admins du domaine', 580, 90, 'group'] },
    e: [['DU', 'S1', 'AdminTo'], ['S1', 'A', 'HasSession'], ['H', 'A', 'ForceChangePassword'], ['A', 'DA', 'MemberOf', true]], why: 'Deux points de départ : n\'importe quel utilisateur, et n\'importe quel membre du support. Une seule coupe suffirait au goulot, mais le goulot est une appartenance légitime : il faut donc couper chaque chemin avant adm-thomas, soit deux coupes.', budgetReal: 2 },
  { t: 'Le chemin le plus court n\'est pas le seul', budget: 3, n: { DU: ['Utilisateurs du domaine', 20, 95, 'group'], Q: ['svc-sql', 200, 5, 'user'], S1: ['SRV-MAINT01', 200, 95, 'pc'], S2: ['SRV-BACKUP01', 200, 180, 'pc'], A: ['adm-thomas', 380, 95, 'user'], B: ['svc-sauvegarde', 380, 180, 'user'], DA: ['Admins du domaine', 560, 95, 'group'] },
    e: [['DU', 'Q', 'Kerberoastable'], ['Q', 'DA', 'MemberOf'], ['DU', 'S1', 'AdminTo'], ['S1', 'A', 'HasSession'], ['A', 'DA', 'MemberOf', true], ['DU', 'S2', 'AdminTo'], ['S2', 'B', 'HasSession'], ['B', 'DA', 'MemberOf']], why: 'Trois chemins indépendants, trois coupes : un comptage qui ne ment pas. Un compte de service n\'a rien à faire dans les Admins du domaine (svc-sql, svc-sauvegarde) ; adm-thomas, lui, y est légitimement, on coupe donc ce qui mène à lui. Un audit des chemins (BloodHound et équivalents) sert exactement à cela.' },
];
W.rwMinCut = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || MC; let ri = 0, cut = new Set();
  el.innerHTML = `<div class="game rw-g rw-g-mc"><div class="rw-g-mch"><b></b><span></span></div><svg viewBox="0 0 640 220" class="gsvg rw-g-mcs"></svg><div class="rw-g-act"><button type="button" class="btn ghost rw-g-reset">Recommencer</button><button type="button" class="btn rw-g-next" hidden>Graphe suivant</button></div><div class="gfb"></div></div>`;
  const paths = () => { const r = R[ri]; const live = r.e.filter((x, i) => !cut.has(i)); let n = 0; const srcs = Object.keys(r.n).filter(k => !r.e.some(x => x[1] === k)); const dfs = (a, seen) => { if (a === 'DA') { n++; return; } for (const [p, q] of live) if (p === a && !seen.has(q)) { seen.add(q); dfs(q, seen); seen.delete(q); } }; srcs.forEach(k => dfs(k, new Set([k]))); return n; };
  const draw = () => {
    const r = R[ri]; const N = r.n; const np = paths(); const max = r.budgetReal || r.budget;
    $(el, '.rw-g-mch b').textContent = `Graphe ${ri + 1} / ${R.length} · ${r.t}`; $(el, '.rw-g-mch span').innerHTML = `Coupes : <b>${cut.size} / ${max}</b> · Chemins : <b class="${np ? 'bad' : 'ok'}">${np}</b>`;
    $(el, 'svg').innerHTML = r.e.map(([a, b, t, legit], i) => { const [, x1, y1] = N[a], [, x2, y2] = N[b]; const ax = x1 + 40, bx = x2 + 40; const mx = (ax + bx) / 2, my = (y1 + y2) / 2; return `<g class="rw-g-e ${cut.has(i) ? 'cut' : ''} ${legit ? 'legit' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${esc(N[a][0])} ${t} ${esc(N[b][0])}"><line x1="${ax}" y1="${y1 + 22}" x2="${bx}" y2="${y2 + 22}" class="hit"/><line x1="${ax}" y1="${y1 + 22}" x2="${bx}" y2="${y2 + 22}" class="ln"/><text x="${mx}" y="${my + 16}">${t}</text>${cut.has(i) ? `<text x="${mx}" y="${my + 30}" class="x">✕</text>` : ''}</g>`; }).join('') + Object.entries(N).map(([k, [lab, x, y, kind]]) => `<g class="rw-g-n ${k === 'DA' ? 'tgt' : !r.e.some(x => x[1] === k) ? 'src' : ''}"><rect x="${x}" y="${y + 6}" width="80" height="32" rx="8"/><g transform="translate(${x + 4},${y + 12}) scale(.8)" class="i">${ICO[kind]}</g><text x="${x + 47}" y="${y + 26}">${esc(lab.length > 12 ? lab.slice(0, 11) + '…' : lab)}</text><title>${esc(lab)}</title></g>`).join('');
    if (!np) { const last = ri === R.length - 1; fb(el, true, `<b>Plus aucun chemin.</b> ${r.why}`); $(el, '.rw-g-next').hidden = last; if (last) solve(); }
    else fb(el, true, `Clique une relation pour la couper. Les appartenances en pointillé sont légitimes : on ne les coupe pas. Chaque groupe sans flèche entrante est un point de départ : l'attaquant peut y compromettre un compte.`);
  };
  const tog = i => { const r = R[ri]; const e = r.e[i]; if (e[3]) { fb(el, false, `<b>${esc(r.n[e[0]][0])} est légitimement membre des ${esc(r.n[e[1]][0])}.</b> Retirer cette appartenance casse l'administration. Coupe plutôt ce qui mène à ce compte.`); return; } if (cut.has(i)) cut.delete(i); else { if (cut.size >= (r.budgetReal || r.budget)) { fb(el, false, 'Budget de coupes atteint : retire une coupe ou recommence.'); return; } cut.add(i); } draw(); };
  el.addEventListener('click', e => { const g = e.target.closest('.rw-g-e'); if (g) tog(+g.dataset.i); if (e.target.closest('.rw-g-reset')) { cut = new Set(); draw(); } if (e.target.closest('.rw-g-next')) { ri++; cut = new Set(); $(el, '.rw-g-next').hidden = true; draw(); } });
  el.addEventListener('keydown', e => { const g = e.target.closest('.rw-g-e'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tog(+g.dataset.i); } });
  draw();
};

// ===================================================================== 3. Tri des alertes (vrai positif, bénin, faux positif)
const TRI = [
  { a: 'Accès suspect à la mémoire du processus LSASS', sev: 'Élevée', dev: 'SRV-MAINT01 · serveur du prestataire', who: 'svc-technalp', when: 'Mardi 22:41', ctx: 'Une session de adm-thomas (Admins du domaine) est ouverte sur ce serveur depuis 16:31.', ans: 0, w: 'Lire LSASS la nuit, sur un serveur où un administrateur du domaine a une session : vrai positif. C\'est l\'alerte que l\'infogérant avait fermée.' },
  { a: 'Ouverture de session RDP d\'un administrateur', sev: 'Faible', dev: 'SRV-ADM01 · serveur d\'administration', who: 'adm-quentin', when: 'Lundi 09:46', ctx: 'Depuis PAW-QUENTIN, le poste d\'administration dédié. Ticket de changement ouvert.', ans: 1, w: 'Activité attendue : le bon compte, depuis le bon poste, à une heure normale, avec un ticket.' },
  { a: 'Pulvérisation de mots de passe', sev: 'Faible', dev: 'Portail de connexion', who: '46 comptes', when: 'Samedi 00:40', ctx: 'Un compte a renvoyé « MFA requise » : son mot de passe était donc correct.', ans: 0, w: 'Vrai positif, même si la MFA a tenu : un mot de passe a été trouvé, et il faut chercher si un compte sans MFA est tombé.' },
  { a: 'Outil d\'administration à distance détecté', sev: 'Moyenne', dev: 'PC-IT-05', who: 'h.dupuis (support)', when: 'Jeudi 14:12', ctx: 'L\'outil de prise en main à distance validé par la DSI, version signée, utilisé pendant un appel au support.', ans: 1, w: 'Bénin : l\'outil est approuvé et l\'usage correspond. Note-le dans les exclusions documentées, pas dans un oubli.' },
  { a: 'Suppression des clichés instantanés de volume', sev: 'Élevée', dev: 'SRV-FICHIERS01', who: 'svc-sauvegarde2', when: 'Samedi 03:38', ctx: 'Le compte a été créé il y a huit jours, hors de tout ticket.', ans: 0, w: 'Vrai positif, et urgent : c\'est l\'étape juste avant le chiffrement.' },
  { a: 'Fichier détecté comme logiciel malveillant', sev: 'Moyenne', dev: 'PC-MKT-08', who: 'j.morel', when: 'Mercredi 11:03', ctx: 'Le fichier est un modèle Excel interne ; l\'éditeur a reconnu une signature erronée et l\'a retirée le lendemain.', ans: 2, w: 'Faux positif : la détection elle-même était fausse. On le classe ainsi pour que l\'éditeur et tes statistiques le sachent.' },
];
const TRIO = ['Vrai positif', 'Bénin, activité attendue', 'Faux positif'];
W.rwTriage = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || TRI, (b, r, done) => {
  b.innerHTML = `<div class="rw-g-alert"><div class="rw-g-ah"><span class="rw-g-sev ${r.sev === 'Élevée' ? 'hi' : r.sev === 'Moyenne' ? 'me' : 'lo'}">${esc(r.sev)}</span><b>${esc(r.a)}</b></div><dl><dt>Appareil</dt><dd>${esc(r.dev)}</dd><dt>Compte</dt><dd>${esc(r.who)}</dd><dt>Quand</dt><dd>${esc(r.when)}</dd><dt>Contexte</dt><dd>${esc(r.ctx)}</dd></dl></div><div class="pickopts">${TRIO.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.ans) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.ans, r.w); });
}, solve, 'Tu es d\'astreinte. Classe chaque alerte comme dans la console.');

// ===================================================================== 4. 3-2-1-1-0 face à l'attaquant
const COPIES = [
  { id: 'nas', t: 'NAS du siège, partage SMB, identifiants du domaine', media: 'disque', off: false, imm: false, reach: true, ic: 'disk' },
  { id: 'nas2', t: 'Second NAS dans la salle serveur, même domaine', media: 'disque', off: false, imm: false, reach: true, ic: 'disk' },
  { id: 'vss', t: 'Clichés instantanés sur les serveurs eux-mêmes', media: 'disque', off: false, imm: false, reach: true, ic: 'disk' },
  { id: 'hard', t: 'Dépôt Linux durci, immuable 14 jours, hors domaine', media: 'disque', off: false, imm: true, reach: false, ic: 'lock' },
  { id: 'obj', t: 'Stockage objet hors site, verrouillage en mode conformité', media: 'objet', off: true, imm: true, reach: false, ic: 'cloud' },
  { id: 'tape', t: 'Bandes LTO au coffre, rotation mensuelle', media: 'bande', off: true, imm: true, reach: false, ic: 'tape' },
];
W.rwBackup = (el, o = {}, solve = () => {}) => {
  const max = o.max || 3; const pick = new Set(); let test = false, attacked = null;
  el.innerHTML = `<div class="game rw-g rw-g-bk"><div class="rw-g-bkl"><h5>Tes copies de sauvegarde · ${max} au maximum</h5><div class="rw-g-copies"></div><label class="rw-g-test"><input type="checkbox"> Test de restauration automatique chaque semaine</label></div><div class="rw-g-bkr"><h5>Règle 3-2-1-1-0</h5><ul class="rw-g-rule"></ul><button type="button" class="btn rw-g-atk">L'attaquant prend le domaine</button></div><div class="gfb"></div></div>`;
  const rule = () => { const c = COPIES.filter(x => pick.has(x.id)); return [['3 copies des données (la production + 2 sauvegardes)', c.length >= 2], ['2 supports différents', new Set(c.map(x => x.media)).size >= 2], ['1 copie hors site', c.some(x => x.off)], ['1 copie hors ligne ou immuable', c.some(x => x.imm)], ['0 erreur à la restauration (testée)', test]]; };
  const draw = () => {
    $(el, '.rw-g-copies').innerHTML = COPIES.map(x => `<button type="button" class="rw-g-copy ${pick.has(x.id) ? 'on' : ''} ${attacked && pick.has(x.id) ? (x.reach ? 'dead' : 'alive') : ''}" data-c="${x.id}" aria-pressed="${pick.has(x.id)}">${ic(x.ic)}<span>${esc(x.t)}</span>${attacked && pick.has(x.id) ? `<b>${x.reach ? 'Supprimée' : 'Intacte'}</b>` : ''}</button>`).join('');
    $(el, '.rw-g-rule').innerHTML = rule().map(([t, ok]) => `<li class="${ok ? 'ok' : ''}">${ic(ok ? 'check' : 'x')}${t}</li>`).join('');
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (b) { attacked = null; const id = b.dataset.c; if (pick.has(id)) pick.delete(id); else if (pick.size < max) pick.add(id); else { fb(el, false, `${max} copies au maximum : le budget de stockage est limité.`); return; } fb(el, true, 'Composition modifiée. Lance l\'attaque pour voir ce qui survit.'); draw(); return; }
    if (e.target.closest('.rw-g-atk')) {
      if (!pick.size) { fb(el, false, 'Choisis au moins une copie.'); return; }
      attacked = true; draw(); const alive = COPIES.filter(x => pick.has(x.id) && !x.reach); const rok = rule().every(r => r[1]);
      if (alive.length && rok) { fb(el, true, `<b>${alive.length} copie${alive.length > 1 ? 's' : ''} intacte${alive.length > 1 ? 's' : ''}, règle respectée.</b> Avec les droits d'administrateur du domaine, l'attaquant a supprimé tout ce qu'il pouvait atteindre ; il ne peut ni effacer l'immuable ni toucher le hors ligne. Et tu sais que la restauration fonctionne.`); solve(); }
      else if (alive.length) fb(el, true, `<b>Une copie a survécu</b>, mais la règle n'est pas complète : ${rule().filter(r => !r[1]).map(r => r[0].toLowerCase()).join(', ')}.`);
      else fb(el, false, '<b>Tout a disparu.</b> Chaque copie était joignable avec des identifiants du domaine : l\'attaquant les a toutes supprimées avant de chiffrer.');
    }
  });
  $(el, '.rw-g-test input').addEventListener('change', e => { test = e.target.checked; attacked = null; draw(); });
  draw(); fb(el, true, 'Compose ta stratégie de sauvegarde, puis donne à l\'attaquant les droits d\'administrateur du domaine.');
};
})(typeof window !== 'undefined' ? window : globalThis);

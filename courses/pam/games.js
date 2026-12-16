(function (G) {
'use strict';
/* Mini-jeux propres au cours « Comptes à privilèges ». Chacun appelle solve() quand l'objectif est atteint. */
const K = G.GAMEKIT || {};
const esc = K.esc || (x => String(x).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c])));
const shuffle = K.shuffle || (a => a.slice());
function frame(el, title, intro, body) {
  el.innerHTML = `<section class="pm-root pm-game"><h3>${esc(title)}</h3><p class="pm-gintro">${intro}</p>${body}<div class="pm-gbar"><button type="button" class="pm-btn pm-primary" data-check>Vérifier</button><output class="pm-gout" aria-live="polite">À toi de jouer.</output></div></section>`;
  const root = el.firstElementChild, out = root.querySelector('output');
  let done = false;
  return {
    root,
    report(ok, msg, solve) {
      if (done) return;
      out.className = 'pm-gout ' + (ok ? 'pm-gok' : 'pm-gko');
      out.innerHTML = msg;
      if (ok) { done = true; root.querySelectorAll('input,button,select').forEach(x => { x.disabled = true; }); solve(); }
    },
    onCheck(fn) { root.querySelector('[data-check]').addEventListener('click', fn); },
  };
}

/* 1. Couper les chemins vers Domain Admins sans casser l'exploitation */
G.GAMES.pmPath = (el, opts = {}, solve = () => {}) => {
  const edges = [
    { id: 'e1', from: 'Thomas', to: 'Support-N2', label: 'Thomas est membre de Support-N2', legit: false },
    { id: 'e2', from: 'Support-N2', to: 'Administrators', label: 'Support-N2 est imbriqué dans Administrators', legit: false },
    { id: 'e3', from: 'Léa', to: 'Support-N2', label: 'Léa est membre de Support-N2', legit: true },
    { id: 'e4', from: 'Support-N2', to: 'Reset-Boutique', label: 'Support-N2 peut réinitialiser les mots de passe de la boutique', legit: true },
    { id: 'e5', from: 'PC-LEA', to: 'adm-ql01', label: 'adm-ql01 a ouvert une session sur PC-LEA (identifiants en mémoire)', legit: false },
    { id: 'e6', from: 'Léa', to: 'PC-LEA', label: 'Léa est administratrice locale de PC-LEA', legit: true },
    { id: 'e7', from: 'adm-ql01', to: 'Domain Admins', label: 'adm-ql01 est membre de Domain Admins', legit: true },
    { id: 'e8', from: 'svc-scan', to: 'Account Operators', label: 'svc-scan est membre d’Account Operators', legit: false },
    { id: 'e9', from: 'Account Operators', to: 'Domain Admins', label: 'Account Operators peut modifier des comptes non protégés… et des groupes mal protégés', legit: false },
    { id: 'e10', from: 'Administrators', to: 'Domain Admins', label: 'Administrators contrôle les contrôleurs de domaine', legit: true },
  ];
  const order = shuffle(edges.slice());
  const f = frame(el, 'Couper les chemins vers le Tier 0', 'Chaque relation ci-dessous existe chez Aurora. Coche celles à supprimer pour qu’aucun compte du Tier 2 (Thomas, Léa, svc-scan) n’atteigne <b>Domain Admins</b>, sans retirer un droit dont l’exploitation a besoin. Quatre coupures suffisent.',
    `<fieldset class="pm-gfield"><legend>Relations à supprimer</legend>${order.map(e => `<label class="pm-check"><input type="checkbox" value="${e.id}"><span>${esc(e.label)}</span></label>`).join('')}</fieldset><div class="pm-gpreview" aria-live="polite"></div>`);
  const reach = (cut, start) => {
    const seen = new Set([start]), todo = [start];
    while (todo.length) { const n = todo.pop(); for (const e of edges) if (!cut.includes(e.id) && e.from === n && !seen.has(e.to)) { seen.add(e.to); todo.push(e.to); } }
    return seen;
  };
  const state = () => {
    const cut = [...f.root.querySelectorAll('input:checked')].map(x => x.value);
    const bad = ['Thomas', 'Léa', 'svc-scan'].filter(s => reach(cut, s).has('Domain Admins'));
    f.root.querySelector('.pm-gpreview').innerHTML = ['Thomas', 'Léa', 'svc-scan'].map(s => `<p><b>${esc(s)}</b> → ${reach(cut, s).has('Domain Admins') ? '<span class="pm-gko">atteint Domain Admins</span>' : '<span class="pm-gok">bloqué</span>'}</p>`).join('');
    return { cut, bad };
  };
  f.root.addEventListener('change', state); state();
  f.onCheck(() => {
    const { cut, bad } = state();
    const broken = edges.filter(e => e.legit && cut.includes(e.id));
    if (bad.length) return f.report(false, `${esc(bad.join(', '))} atteint encore Domain Admins. Suis chaque flèche jusqu’au bout : une session ouverte sur un poste est aussi un chemin.`, solve);
    if (broken.length) return f.report(false, `Tu as coupé une relation utile : « ${esc(broken[0].label)} ». Le Service Desk en a besoin ; cherche le lien qui ne sert qu’à l’attaquant.`, solve);
    f.report(true, 'Chemins coupés : l’imbrication de Support-N2, la session T0 sur un poste T2 et les deux liens d’Account Operators. Les droits métier restent intacts.', solve);
  });
};

/* 2. Calculer l'exposition au privilège permanent */
G.GAMES.pmJit = (el, opts = {}, solve = () => {}) => {
  const people = [
    { n: 'Quentin (adm-ql01)', act: 18 }, { n: 'Sofiane (adm-sb01)', act: 10 }, { n: 'Karim (compte quotidien)', act: 1 }, { n: 'Ondalis (prestataire)', act: 3 },
  ];
  const modes = [['perm', 'Actif permanent'], ['jit8', 'Éligible, 8 h max'], ['jit2', 'Éligible, 2 h max'], ['none', 'Aucun rôle']];
  const f = frame(el, 'Mesurer l’exposition au privilège', 'Pour chaque titulaire du rôle Administrateur général, choisis une forme d’attribution. L’indicateur compte les <b>heures-privilège par mois</b> : le temps pendant lequel un jeton volé donnerait le rôle. Vise moins de 60 h, sans laisser l’astreinte sans recours (deux comptes d’urgence restent actifs en permanence, hors calcul).',
    `<table class="pm-gtable"><thead><tr><th scope="col">Titulaire</th><th scope="col">Activations par mois</th><th scope="col">Attribution</th></tr></thead><tbody>${people.map((p, i) => `<tr><td>${esc(p.n)}</td><td>${p.act}</td><td><select data-i="${i}" aria-label="Attribution de ${esc(p.n)}">${modes.map(([v, l]) => `<option value="${v}"${v === 'perm' ? ' selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table><div class="pm-gmeter"><span>Heures-privilège par mois</span><b data-total>0</b><div class="pm-bar"><i data-bar></i></div></div>`);
  const calc = () => {
    const sel = [...f.root.querySelectorAll('select')].map(s => s.value);
    let h = 0;
    sel.forEach((m, i) => { const p = people[i]; h += m === 'perm' ? 730 : m === 'jit8' ? p.act * 8 : m === 'jit2' ? p.act * 2 : 0; });
    f.root.querySelector('[data-total]').textContent = h + ' h';
    f.root.querySelector('[data-bar]').style.width = Math.min(100, Math.round(h / 29.2)) + '%';
    return { sel, h };
  };
  f.root.addEventListener('change', calc); calc();
  f.onCheck(() => {
    const { sel, h } = calc();
    if (sel[3] !== 'none') return f.report(false, 'Le prestataire n’a aucune raison de détenir le rôle le plus élevé du locataire : ses interventions passent par des rôles ciblés ou par le coffre.', solve);
    if (sel[2] !== 'none') return f.report(false, 'Le compte quotidien de Karim lit des courriels et navigue : il ne doit porter aucun rôle d’administration, même éligible. S’il en a besoin, il utilise un compte dédié.', solve);
    if (sel[0] === 'none' && sel[1] === 'none') return f.report(false, 'Plus personne ne peut administrer en dehors des comptes d’urgence : les ouvrir chaque semaine ruinerait leur valeur. Garde au moins un administrateur éligible.', solve);
    if (h > 60) return f.report(false, `${h} h par mois : encore trop. Une attribution permanente vaut 730 h, quel que soit l’usage réel.`, solve);
    f.report(true, `${h} h par mois au lieu de 2 920 : chaque activation est bornée, justifiée et tracée. C’est tout l’intérêt du juste à temps.`, solve);
  });
};

/* 3. Écrire une règle sudo sans évasion vers un shell root */
G.GAMES.pmSudo = (el, opts = {}, solve = () => {}) => {
  const specs = [
    { s: '/usr/bin/systemctl reload nginx', task: 'reload', esc: false },
    { s: '/usr/bin/systemctl * nginx', task: 'reload', esc: true, why: 'le joker accepte « systemctl edit nginx », qui ouvre un éditeur en root' },
    { s: '/usr/sbin/nginx -t', task: 'test', esc: false },
    { s: 'sudoedit /etc/nginx/sites-available/*', task: 'edit', esc: false },
    { s: '/usr/bin/vim /etc/nginx/sites-available/*', task: 'edit', esc: true, why: 'vim lancé en root exécute « :!/bin/sh »' },
    { s: '/usr/bin/journalctl -u nginx --no-pager', task: 'logs', esc: false },
    { s: '/usr/bin/journalctl -u nginx', task: 'logs', esc: true, why: 'journalctl ouvre le pager less en root, et « !sh » donne un shell' },
    { s: '/usr/bin/less /var/log/nginx/error.log', task: 'logs', esc: true, why: 'less permet de lancer un shell avec « !sh »' },
    { s: 'ALL', task: 'all', esc: true, why: 'ALL autorise toute commande, donc un shell' },
  ];
  const tasks = { reload: 'recharger nginx', test: 'tester la configuration', edit: 'modifier un site', logs: 'lire les journaux de nginx' };
  const order = shuffle(specs.slice());
  const f = frame(el, 'La règle sudo de web-ops', `L’équipe web-ops doit pouvoir : ${Object.values(tasks).join(', ')}. Compose la liste de commandes de <code>%web-ops ALL=(root)</code> : chaque besoin couvert, aucune évasion vers un shell root.`,
    `<fieldset class="pm-gfield"><legend>Spécifications de commandes</legend>${order.map((x, i) => `<label class="pm-check"><input type="checkbox" value="${specs.indexOf(x)}"><code>${esc(x.s)}</code></label>`).join('')}</fieldset><pre class="pm-gcode" aria-live="polite"></pre>`);
  const show = () => { const sel = [...f.root.querySelectorAll('input:checked')].map(x => specs[+x.value]); f.root.querySelector('pre').textContent = '%web-ops ALL=(root) ' + (sel.map(x => x.s).join(', ') || '…'); return sel; };
  f.root.addEventListener('change', show); show();
  f.onCheck(() => {
    const sel = show();
    const bad = sel.find(x => x.esc);
    if (bad) return f.report(false, `<code>${esc(bad.s)}</code> : ${esc(bad.why)}.`, solve);
    const missing = Object.keys(tasks).filter(t => !sel.some(x => x.task === t));
    if (missing.length) return f.report(false, `Besoin non couvert : ${esc(tasks[missing[0]])}.`, solve);
    f.report(true, 'Règle sûre : arguments exacts, sudoedit pour l’édition (l’éditeur tourne avec les droits de l’utilisateur sur une copie), journalctl sans pager.', solve);
  });
};

/* 4. Le videur SSH : accepter ou refuser un certificat */
G.GAMES.pmCert = (el, opts = {}, solve = () => {}) => {
  const rounds = [
    { cert: 'Key ID: "quentin-web-ops"\nSerial: 1001\nValid: from 2026-12-14T10:13:00 to 2026-12-14T18:13:00\nPrincipals:\n        web-ops', ctx: 'Connexion : quentin@web01 à 11:02. /etc/ssh/auth_principals/quentin contient « web-ops ». Aucune KRL.', a: 0, w: 'AC de confiance, dans la période de validité, principal présent dans le fichier du compte : accepté.' },
    { cert: 'Key ID: "hugo-astreinte"\nSerial: 1017\nValid: from 2026-12-13T20:00:00 to 2026-12-14T04:00:00\nPrincipals:\n        web-ops', ctx: 'Connexion : hugo@web01 lundi 14 décembre à 09:40.', a: 2, w: 'Le certificat a expiré à 4 h. C’est voulu : une durée courte remplace la révocation dans la plupart des cas.' },
    { cert: 'Key ID: "ines-dev"\nSerial: 1020\nValid: from 2026-12-14T08:00:00 to 2026-12-14T16:00:00\nPrincipals:\n        dev-web', ctx: 'Connexion : ines@web01 à 10:15. /etc/ssh/auth_principals/ines contient « web-ops ».', a: 1, w: 'Le principal du certificat (dev-web) ne figure pas dans le fichier de principaux du compte ines.' },
    { cert: 'Key ID: "ondalis-astreinte"\nSerial: 2002\nValid: from 2026-12-09T10:00:00 to 2027-01-08T10:00:00\nPrincipals:\n        web-ops', ctx: 'Connexion : ondalis@web01 à 10:20. RevokedKeys /etc/ssh/revoked_keys contient « serial: 2002 » pour l’AC d’Aurora.', a: 3, w: 'Le numéro de série est dans la KRL : sshd refuse le certificat avant même de regarder les principaux.' },
    { cert: 'Key ID: "quentin-root"\nSerial: 1030\nValid: forever\nPrincipals:\n        root', ctx: 'Connexion : root@web01. Le certificat est signé par une AC générée sur le portable de Quentin, absente de TrustedUserCAKeys.', a: 1, w: 'Une AC inconnue ne vaut rien : sshd ne vérifie la signature qu’avec les clés de TrustedUserCAKeys. Et un certificat « forever » pour root ne devrait jamais exister.' },
  ];
  const opts4 = ['Accepté', 'Refusé : AC ou principal', 'Refusé : expiré', 'Refusé : révoqué'];
  let i = 0;
  const f = frame(el, 'Le videur SSH', 'Tu joues le rôle de sshd sur web01 (<code>TrustedUserCAKeys /etc/ssh/user_ca.pub</code>, <code>AuthorizedPrincipalsFile /etc/ssh/auth_principals/%u</code>). Pour chaque certificat, rends ton verdict.', '<div class="pm-ground"></div>');
  const ground = f.root.querySelector('.pm-ground');
  f.root.querySelector('[data-check]').hidden = true;
  const draw = () => {
    const r = rounds[i];
    ground.innerHTML = `<p class="pm-gstep">Certificat ${i + 1} / ${rounds.length}</p><pre class="pm-gcode">${esc(r.cert)}</pre><p>${esc(r.ctx)}</p><div class="pm-gchoices">${opts4.map((o, k) => `<button type="button" class="pm-btn" data-k="${k}">${esc(o)}</button>`).join('')}</div>`;
  };
  ground.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const r = rounds[i];
    if (+b.dataset.k !== r.a) { f.root.querySelector('output').className = 'pm-gout pm-gko'; f.root.querySelector('output').textContent = 'Pas tout à fait : relis la période de validité, le principal et la KRL.'; return; }
    i++;
    if (i === rounds.length) { ground.innerHTML = '<p>Cinq verdicts justes.</p>'; f.report(true, esc(r.w) + ' Tu sais lire un certificat comme sshd.', solve); return; }
    f.root.querySelector('output').className = 'pm-gout pm-gok';
    f.root.querySelector('output').textContent = r.w;
    draw();
  });
  draw();
};

/* 5. Bris de glace : dérouler la procédure dans un ordre défendable */
G.GAMES.pmBreak = (el, opts = {}, solve = () => {}) => {
  const acts = [
    ['notify', 'Prévenir Karim et le SOC de l’ouverture'],
    ['open', 'Ouvrir l’enveloppe urgence02 et noter le motif'],
    ['paw', 'Se connecter depuis une PAW avec la clé FIDO2 du coffre'],
    ['fix', 'Corriger la stratégie d’accès conditionnel fautive'],
    ['rotate', 'Renouveler le mot de passe du compte d’urgence'],
    ['report', 'Rédiger le rapport post-incident'],
    ['seal1', 'Sceller la nouvelle enveloppe (premier dépositaire)'],
    ['seal2', 'Sceller la nouvelle enveloppe (second dépositaire)'],
  ];
  const deps = { open: ['notify'], paw: ['open'], fix: ['paw'], rotate: ['fix'], report: ['fix'], seal1: ['rotate'], seal2: ['seal1'] };
  const done = [];
  const f = frame(el, 'Dérouler un bris de glace', '21 h 40, panne du service MFA : plus personne ne peut activer de rôle. Clique les actions dans un ordre défendable devant un auditeur. Une action dont le prérequis manque est refusée.',
    `<div class="pm-gchoices pm-gcol">${shuffle(acts.slice()).map(([k, l]) => `<button type="button" class="pm-btn" data-a="${k}">${esc(l)}</button>`).join('')}</div><ol class="pm-glog" aria-live="polite"></ol>`);
  f.root.querySelector('[data-check]').hidden = true;
  const why = { open: 'L’ouverture se fait après avoir prévenu : sinon l’alerte du SOC ressemble à une attaque.', paw: 'Le compte n’est utilisable qu’une fois l’enveloppe ouverte.', fix: 'Agis depuis la PAW, pas depuis le premier poste venu.', rotate: 'On renouvelle une fois l’intervention terminée : le secret a été vu.', report: 'Le rapport décrit l’intervention : termine-la d’abord.', seal1: 'Ne scelle jamais un secret qui a déjà servi : renouvelle-le avant.', seal2: 'Il faut d’abord un premier scellé.' };
  f.root.querySelector('.pm-gchoices').addEventListener('click', e => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    const k = b.dataset.a;
    const miss = (deps[k] || []).filter(d => !done.includes(d));
    const out = f.root.querySelector('output');
    if (miss.length) { out.className = 'pm-gout pm-gko'; out.textContent = why[k]; return; }
    done.push(k); b.disabled = true;
    f.root.querySelector('.pm-glog').insertAdjacentHTML('beforeend', `<li>${esc(acts.find(a => a[0] === k)[1])}</li>`);
    out.className = 'pm-gout pm-gok'; out.textContent = 'Étape validée.';
    if (done.length === acts.length) f.report(true, 'Procédure complète : ouverture annoncée, usage depuis une PAW, secret renouvelé, rapport et double scellement. L’accès d’urgence redevient sûr.', solve);
  });
};
})(typeof window !== 'undefined' ? window : globalThis);
